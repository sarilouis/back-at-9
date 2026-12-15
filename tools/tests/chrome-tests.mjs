// End-to-end tests in headless Chrome: builds the Chrome package, loads it into a fresh profile, and checks
// "Week starts on", search words, "Where tabs come back" and that the pages open without errors.
// Needs Node 22 or later, Python 3 (for build.py) and Chrome. Takes about a minute.
//
//   node tools/tests/chrome-tests.mjs [path to chrome.exe]
//
// Chrome is found at its usual place on Windows, macOS and Linux, or set CHROME to its path.
// Exits with 1 if a check fails. The tests run against made-up tabs (example.com) in a throwaway profile.
//
// Chrome no longer accepts --load-extension, so the extension is loaded through the DevTools Extensions domain,
// as in tools/store-screenshots/shoot-store.mjs.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const REPO = path.resolve(DIR, '..', '..');
const PORT = 9347;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
	const candidates = [process.argv[2], process.env.CHROME,
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		'/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'];
	return candidates.find(p => p && fs.existsSync(p));
}
const BROWSER = findChrome();
if (!BROWSER) { console.error('Chrome not found. Pass its path, or set CHROME.'); process.exit(2); }

// Build, then unpack the Chrome package: it's what the store gets (service worker only, Chrome's permissions)
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'back-at-9-tests-'));
const EXT = path.join(WORK, 'ext');
const python = process.platform === 'win32' ? 'python' : 'python3';
const run = (args, what) => {
	const r = spawnSync(python, args, {cwd: REPO, encoding: 'utf-8'});
	if (r.status !== 0) { console.error(`${what} failed:\n${r.stdout || ''}${r.stderr || r.error || ''}`); process.exit(2); }
};
run(['build.py'], 'python build.py');
const version = JSON.parse(fs.readFileSync(path.join(REPO, 'manifest.json'), 'utf-8')).version;
run(['-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(REPO, 'build', `back-at-9-${version}-chrome.zip`), EXT], 'Unpacking the Chrome package');

const br = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(WORK, 'profile')}`,
	'--no-first-run', '--no-default-browser-check', '--enable-unsafe-extension-debugging', '--lang=en-US'], {stdio: 'ignore'});
let finished = false;
async function finish(code) {
	if (finished) return; finished = true;
	try { ws && ws.close() } catch {}
	br.kill();
	await sleep(1000);
	try { fs.rmSync(WORK, {recursive: true, force: true}) } catch {}	// Chrome may still hold the profile on Windows
	process.exit(code);
}
setTimeout(() => { console.error('Timed out after 4 minutes'); finish(2); }, 4 * 60 * 1000).unref();

let ver, ws;
for (let i = 0; i < 75 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); } }
if (!ver) { console.error('Chrome did not start'); await finish(2); }
console.log(`${ver.Browser}, Back at 9 ${version}`);
ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let nid = 0; const pending = new Map(); const errors = [];
ws.onmessage = m => {
	const d = JSON.parse(m.data);
	if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
	if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
};
const send = (method, params = {}, sessionId) => new Promise(r => { const id = ++nid; pending.set(id, r); ws.send(JSON.stringify({id, method, params, sessionId})); });

const loaded = await send('Extensions.loadUnpacked', {path: EXT});
if (!loaded.result) { console.error('Could not load the extension:', JSON.stringify(loaded.error)); await finish(2); }
const extId = loaded.result.id;
let sw;
for (let i = 0; i < 75 && !sw; i++) {
	const {result} = await send('Target.getTargets');
	sw = result.targetInfos.find(t => t.url === `chrome-extension://${extId}/scripts/service-worker.js`);
	if (!sw) await sleep(200);
}
if (!sw) { console.error('The service worker did not start'); await finish(2); }
const {result: {sessionId: swSession}} = await send('Target.attachToTarget', {targetId: sw.targetId, flatten: true});
await send('Runtime.enable', {}, swSession);
await sleep(1000);	// let onInstalled save the default settings

// Runs an async function body in a page or the service worker and returns its result
const evalIn = async (sessionId, body) => {
	const res = await send('Runtime.evaluate', {expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true}, sessionId);
	if (res.result.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description || JSON.stringify(res.result.exceptionDetails));
	return res.result.result.value;
};
const bg = body => evalIn(swSession, body);

let failures = 0, passes = 0;
const check = (name, ok, detail) => {
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail !== undefined ? '\n     ' + JSON.stringify(detail) : ''}`);
	ok ? passes++ : failures++;
};

try {
	/* ---------- Week starts on ---------- */
	await bg(`var o = await getOptions(); o.weekStart = 1; await saveOptions(o); await new Promise(r => setTimeout(r, 300))`);
	check('the background follows "Week starts on" when it changes', await bg(`return dayjs.Ls.en.weekStart`) === 1);
	// every day of one week, Mon 14 to Sun 20 Dec 2026, with the week starting on Monday
	const wk = await bg(`
		var out = {};
		for (var d = 14; d <= 20; d++) {
			var now = dayjs('2026-12-' + d + 'T10:00:00');
			out[now.format('ddd')] = {sat: nextWeekday(now, 6).format('ddd D'), mon: nextWeekday(now, 1).format('ddd D'), weekStart: now.startOf('week').format('ddd D')};
		}
		return out;`);
	check('Saturday from a Monday is the coming Saturday', wk.Mon.sat === 'Sat 19', wk);
	check('Saturday from a Saturday is a week away', wk.Sat.sat === 'Sat 26', wk);
	check('Saturday from a Sunday is six days away, not yesterday', wk.Sun.sat === 'Sat 26', wk);
	check('Next Monday from a Sunday is tomorrow', wk.Sun.mon === 'Mon 21', wk);
	check('Next Monday from a Monday is a week away', wk.Mon.mon === 'Mon 21', wk);
	check('weeks start on Monday, Sunday included', Object.values(wk).every(d => d.weekStart === 'Mon 14'), wk);
	const choices = await bg(`var c = await getChoices(); return {sat: c.weekend.time.format('ddd'), mon: c.monday.time.format('ddd'), satRepeat: c.weekend.repeatTimeString, monRepeat: c.monday.repeatTimeString}`);
	check('the Saturday and Next Monday options land on their days', choices.sat === 'Sat' && choices.mon === 'Mon' && choices.satRepeat === 'Saturdays at' && choices.monRepeat === 'Mondays at', choices);
	const repeats = await bg(`
		var res = [];
		for (var start of [0, 1, 3]) {
			applyWeekStart(start);
			var t = dayjs(await calculateNextSnoozeTime({type: 'custom', time: [9, 0], weekly: [0, 3, 6]}));
			res.push({day: t.format('ddd'), ahead: t > dayjs(), withinAWeek: t.diff(dayjs(), 'd') < 7, time: t.valueOf()});
		}
		applyWeekStart(1);
		return res;`);
	check('a weekly repeat comes back on one of its days, within a week, whatever the week start',
		repeats.every(r => ['Sun', 'Wed', 'Sat'].includes(r.day) && r.ahead && r.withinAWeek) && new Set(repeats.map(r => r.time)).size === 1, repeats);

	/* ---------- Search words ---------- */
	const search = await bg(`
		var now = Date.now();
		var due = {id: 'a', title: 'x', url: 'https://a.com', wakeUpTime: now - 1000, timeCreated: now - 5000};
		var onTime = {id: 'b', title: 'x', url: 'https://a.com', wakeUpTime: now - 9000, opened: now - 8000, timeCreated: now - 99999};
		var early = {id: 'c', title: 'x', url: 'https://a.com', wakeUpTime: now + 9000, opened: now - 8000, timeCreated: now - 99999};
		var removed = {id: 'd', title: 'x', url: 'https://a.com', wakeUpTime: now + 9000, opened: now - 8000, deleted: true, timeCreated: now - 99999};
		var q = (t, s) => searchEntry(t, getSearchWords(s));
		return {
			'"due now" and "due" find a due tab': q(due, 'due now') && q(due, 'due'),
			'"on time" finds a tab that came back at its time': q(onTime, 'on time'),
			'"early" finds a tab opened early, "on time" doesn\\'t': q(early, 'early') && !q(early, 'on time'),
			'"removed" finds a removed tab, "on time" doesn\\'t': q(removed, 'removed') && !q(removed, 'on time'),
			'"back" finds history': q(onTime, 'back') && !q(due, 'back'),
			'the old words still work': q(due, 'sleeping') && q(early, 'manually') && q(onTime, 'woke'),
		};`);
	for (const [name, ok] of Object.entries(search)) check(`search: ${name}`, ok);

	/* ---------- Where tabs come back ---------- */
	// two normal windows: A, where the tab is snoozed from, and B, focused: "the window you're using"
	const setup = await bg(`
		var A = await chrome.windows.create({url: 'about:blank'});
		var tab = await chrome.tabs.create({windowId: A.id, url: 'https://example.com/a'});
		await new Promise(r => setTimeout(r, 800));
		tab = await chrome.tabs.get(tab.id);
		var B = await chrome.windows.create({url: 'about:blank', focused: true});
		return {A: A.id, B: B.id, tab: {id: tab.id, url: tab.url, title: tab.title, windowId: tab.windowId}};`);

	// snoozes a copy of the tab for 2 seconds with the setting at `mode`, waits for it to come back, says where it went
	const comeBack = (mode, tweak = '') => bg(`
		var o = await getOptions(); o.comeBack = '${mode}'; await saveOptions(o);
		await chrome.windows.update(${setup.B}, {focused: true});
		var before = (await chrome.windows.getAll()).map(w => w.id);
		var marker = 'come-back-' + Math.random().toString(36).slice(2);
		var res = await snoozeTab(dayjs().add(2, 's').valueOf(), Object.assign({}, ${JSON.stringify(setup.tab)}, {url: 'https://example.com/' + marker}));
		var entry = await getSnoozedTabs(res.tabDBId);
		${tweak}
		var recorded = {windowId: entry.windowId, browserSession: !!entry.browserSession};
		for (var i = 0; i < 40 && !(await getSnoozedTabs(res.tabDBId)).opened; i++) await new Promise(r => setTimeout(r, 500));
		await new Promise(r => setTimeout(r, 800));
		var back = (await chrome.tabs.query({})).find(t => (t.pendingUrl || t.url).includes(marker));
		var after = (await chrome.windows.getAll()).map(w => w.id);
		return {recorded, openedIn: back && back.windowId, newWindows: after.filter(id => !before.includes(id))};`);

	const same = await comeBack('same');
	check('a snooze records its window and browser session', same.recorded.windowId === setup.A && same.recorded.browserSession, same);
	check('"Where they came from": back in the window it was snoozed from', same.openedIn === setup.A, {same, setup});
	const current = await comeBack('current');
	check('"The window you\'re using": not in the window it came from, and no new window', current.openedIn && current.openedIn !== setup.A && !current.newWindows.length, {current, setup});
	const newWindow = await comeBack('new');
	check('"A new window": back in a new window', newWindow.newWindows.length === 1 && newWindow.openedIn === newWindow.newWindows[0], newWindow);
	const restarted = await comeBack('same', `entry.browserSession = 'an-earlier-session'; await saveTab(entry);`);
	check('"Where they came from" after a browser restart: the window you\'re using', restarted.openedIn && restarted.openedIn !== setup.A && !restarted.newWindows.length, {restarted, setup});
	const closed = await comeBack('same', `var C = await chrome.windows.create({url: 'about:blank'}); entry.windowId = C.id; await saveTab(entry); await chrome.windows.remove(C.id); await chrome.windows.update(${setup.B}, {focused: true});`);
	check('"Where they came from" with that window closed: the window you\'re using', closed.openedIn && closed.openedIn !== setup.A && !closed.newWindows.length, closed);

	const together = await bg(`
		var o = await getOptions(); o.comeBack = 'new'; await saveOptions(o);
		var before = (await chrome.windows.getAll()).map(w => w.id);
		var when = dayjs().add(2, 's').valueOf(), all = await getSnoozedTabs();
		all.push({id: 'together1', title: 'one', url: 'https://example.com/together1', wakeUpTime: when, timeCreated: Date.now()});
		all.push({id: 'together2', title: 'two', url: 'https://example.com/together2', wakeUpTime: when, timeCreated: Date.now()});
		await saveTabs(all);
		for (var i = 0; i < 40 && !((await getSnoozedTabs('together1')).opened && (await getSnoozedTabs('together2')).opened); i++) await new Promise(r => setTimeout(r, 500));
		await new Promise(r => setTimeout(r, 800));
		var tabs = await chrome.tabs.query({}), find = s => tabs.find(t => (t.pendingUrl || t.url).includes(s));
		var after = (await chrome.windows.getAll()).map(w => w.id);
		return {newWindows: after.filter(id => !before.includes(id)), one: find('together1')?.windowId, two: find('together2')?.windowId};`);
	check('"A new window": tabs coming back together share one', together.newWindows.length === 1 && together.one === together.two && together.one === together.newWindows[0], together);

	const byHand = await bg(`
		var o = await getOptions(); o.comeBack = 'same'; await saveOptions(o);
		await chrome.windows.update(${setup.B}, {focused: true});
		var res = await snoozeTab(dayjs().add(1, 'h').valueOf(), Object.assign({}, ${JSON.stringify(setup.tab)}, {url: 'https://example.com/by-hand'}));
		await openTab(await getSnoozedTabs(res.tabDBId));
		await new Promise(r => setTimeout(r, 800));
		return (await chrome.tabs.query({})).find(t => (t.pendingUrl || t.url).includes('by-hand'))?.windowId;`);
	check('opened by hand (Snoozed tabs): the window you\'re using, whatever the setting', byHand && byHand !== setup.A, {byHand, setup});

	/* ---------- The pages, with the week starting on Monday ---------- */
	for (const page of ['popup.html', 'nap-room.html', 'settings.html', 'rise-and-shine.html']) {
		const {result: {targetId}} = await send('Target.createTarget', {url: `chrome-extension://${extId}/html/${page}`});
		const {result: {sessionId}} = await send('Target.attachToTarget', {targetId, flatten: true});
		await send('Runtime.enable', {}, sessionId);
		await sleep(2000);
		if (page === 'nap-room.html') {
			const rail = await evalIn(sessionId, `
				var at = start => { applyWeekStart(start); return railSegments(dayjs('2026-12-16T10:00')).find(s => s.key === 'next_week') };
				var monday = dayjs(at(1).start).format('ddd D'), sunday = dayjs(at(0).start).format('ddd D');
				applyWeekStart(1);
				return {monday, sunday};`);
			check('the rail\'s Next week starts on the "Week starts on" day', rail.monday === 'Mon 21' && rail.sunday === 'Sun 20', rail);
		}
		if (page === 'settings.html') {
			const shown = await evalIn(sessionId, `return {comeBack: document.getElementById('comeBack').value,
				pressed: document.querySelector('.seg[data-for=comeBack] [aria-pressed=true]')?.dataset.value, weekStart: document.getElementById('weekStart').value}`);
			check('Settings shows "Where tabs come back" and "Week starts on"', shown.comeBack === 'same' && shown.pressed === 'same' && shown.weekStart === '1', shown);
			const saved = await evalIn(sessionId, `document.querySelector('.seg[data-for=comeBack] [data-value=new]').click(); await new Promise(r => setTimeout(r, 600)); return getOptions('comeBack')`);
			check('clicking a "Where tabs come back" button saves it', saved === 'new', saved);
		}
	}
	await sleep(500);
	check('no errors in the pages or the service worker', errors.length === 0, errors);
} catch (e) {
	console.error('FAIL the tests stopped:', e.message);
	failures++;
}

console.log(failures ? `\n${failures} failed, ${passes} passed` : `\nAll ${passes} passed`);
await finish(failures ? 1 : 0);
