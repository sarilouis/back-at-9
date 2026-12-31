// End-to-end tests in headless Chrome: builds the Chrome package, loads it into a fresh profile, and checks
// "Week starts on", search words, "Where tabs come back", sync, and that the pages open without errors.
// Needs Node 22 or later, Python 3 (for build.py) and Chrome. Takes about two minutes.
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
	'--no-first-run', '--no-default-browser-check', '--enable-unsafe-extension-debugging', `--lang=${process.env.CHROME_LANG || 'en-US'}`], {stdio: 'ignore'});
let finished = false;
async function finish(code) {
	if (finished) return; finished = true;
	try { ws && ws.close() } catch {}
	br.kill();
	await sleep(1000);
	try { fs.rmSync(WORK, {recursive: true, force: true}) } catch {}	// Chrome may still hold the profile on Windows
	process.exit(code);
}
setTimeout(() => { console.error('Timed out after 6 minutes'); finish(2); }, 6 * 60 * 1000).unref();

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
	check('the background follows "Week starts on" when it changes', await bg(`return dayjs.Ls[dayjs.locale()].weekStart`) === 1);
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

	// You're in another app: no window is focused. Headless Chrome always has one, so getAll's answer is changed here.
	const away = await bg(`
		var getAll = chrome.windows.getAll, getLastFocused = chrome.windows.getLastFocused;
		// opened without the focus, so the window used last is another one
		var newest = await chrome.windows.create({url: 'about:blank', focused: false});
		await new Promise(r => setTimeout(r, 500));
		var res = {newest: newest.id, lastFocused: (await getLastFocused.call(chrome.windows)).id, open: (await chrome.windows.getAll()).map(w => w.id), noted: await getUsedWindows()};
		chrome.windows.getAll = (o, cb) => getAll.call(chrome.windows, o, ws => cb(ws.map(w => ({...w, focused: false}))));
		try {
			res.asked = (await getTargetWindow()).id;
			chrome.windows.getLastFocused = async _ => { throw new Error('none') };
			await rememberUsedWindow(newest.id); await rememberUsedWindow(${setup.A}); await rememberUsedWindow(-1);
			res.fromNoted = (await getTargetWindow()).id;
		} finally { chrome.windows.getAll = getAll; chrome.windows.getLastFocused = getLastFocused }
		await chrome.windows.remove(newest.id);
		return res;`);
	check('in another app: the window the browser says was used last, not the newest', away.lastFocused !== away.newest && away.asked === away.lastFocused, {away, setup});
	check('the background notes the windows you use', away.noted.find(id => away.open.includes(id)) === away.lastFocused, away);
	check('in another app: otherwise the last one the background noted', away.fromNoted === setup.A, {away, setup});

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

	/* ---------- Sync ---------- */
	// Headless Chrome isn't signed in, so its sync area stays on this machine. Another device is played by writing
	// its records into the sync area directly, as its browser would. settle: wait for the background's own runs, then run again.
	const OTHER = 'otherDevice00001';
	const settle = `await new Promise(r => setTimeout(r, 1800)); await runSync(); await new Promise(r => setTimeout(r, 1800)); await runSync();`;
	const fromOther = (id, fields = {}, m = 'Date.now()') => `{m: ${m}, d: '${OTHER}', n: 1, p: JSON.stringify(Object.assign({id: '${id}', title: '${id}', url: 'https://example.com/${id}', wakeUpTime: Date.now() + 864e5, timeCreated: Date.now() - 1000, device: '${OTHER}'}, ${JSON.stringify(fields)}))}`;
	const on = await bg(`
		var all = await getSnoozedTabs();
		all.push({id: 'privateOne', title: 'private', url: 'https://example.com/private', incognito: true, wakeUpTime: Date.now() + 864e5, timeCreated: Date.now()});
		all.push({id: 'startupOne', title: 'startup', url: 'https://example.com/startup', startUp: true, wakeUpTime: dayjs().add(20, 'y').valueOf(), timeCreated: Date.now()});
		await saveTabs(all);
		await setSyncConfig({on: true, name: 'Test laptop'});
		${settle}
		var area = await chrome.storage.sync.get(null), tabs = await getSnoozedTabs(), config = await getSyncConfig(), remote = readSyncArea(area);
		var waiting = tabs.filter(t => !t.opened && !t.incognito);
		var byHand = tabs.find(t => t.url === 'https://example.com/by-hand');
		return {
			waiting: waiting.map(t => t.id), synced: Object.keys(remote.entries), history: tabs.filter(t => t.opened).map(t => t.id),
			settings: Object.keys(remote.options), device: area['d:' + config.device], stamped: waiting.every(t => t.device === config.device),
			byHandLocal: {windowId: byHand.windowId, browserSession: !!byHand.browserSession}, byHandSynced: remote.entries[byHand.id] && remote.entries[byHand.id].content,
			startupSynced: remote.entries.startupOne && remote.entries.startupOne.content,
		};`);
	check('sync: turning it on puts every waiting snooze in the sync area', on.waiting.length > 1 && on.waiting.every(id => on.synced.includes(id)), on);
	check('sync: history and private snoozes stay on this device', !on.synced.includes('privateOne') && on.history.every(id => !on.synced.includes(id)), on);
	check('sync: snoozes made here are marked with this device', on.stamped, on);
	check('sync: settings sync, automatic backups don\'t', ['weekStart', 'comeBack', 'syncWake', 'morning'].every(k => on.settings.includes(k)) && !on.settings.includes('backup'), on.settings);
	check('sync: this device is listed with its name', on.device && on.device.n === 'Test laptop' && on.device.a > 0, on.device);
	check('sync: window ids stay on this device', on.byHandLocal.windowId !== undefined && on.byHandSynced && on.byHandSynced.windowId === undefined && on.byHandSynced.browserSession === undefined, on);
	check('sync: a startup snooze\'s time stays on this device', on.startupSynced && on.startupSynced.wakeUpTime === undefined && on.startupSynced.startUp === true, on.startupSynced);

	const remoteChanges = await bg(`
		await chrome.storage.sync.set({'d:${OTHER}': {n: 'Firefox on Mac', a: Date.now() - 36e5}, 's:fromOther1': ${fromOther('fromOther1')}, 's:fromOther2': ${fromOther('fromOther2')}});
		${settle}
		var t = await getSnoozedTabs('fromOther1');
		var arrived = {title: t.title, device: t.device};
		// this browser remembers which window it would come back to; the other device then renames it
		t.windowId = 4242; t.browserSession = 'here'; await saveTab(t);
		${settle}
		var quiet = readSyncArea(await chrome.storage.sync.get(null)).entries.fromOther1.d === '${OTHER}';
		await chrome.storage.sync.set({'s:fromOther1': ${fromOther('fromOther1', {title: 'Renamed there'}, 'Date.now() + 5')}});
		${settle}
		t = await getSnoozedTabs('fromOther1');
		var renamed = {title: t.title, windowId: t.windowId, browserSession: t.browserSession};
		t.title = 'Renamed here'; await saveTab(t);
		${settle}
		var head = readSyncArea(await chrome.storage.sync.get(null)).entries.fromOther1;
		return {arrived, quiet, renamed, pushed: {title: head.content.title, d: head.d, me: (await getSyncConfig()).device}};`);
	check('sync: a snooze from another device arrives, marked with that device', remoteChanges.arrived.title === 'fromOther1' && remoteChanges.arrived.device === OTHER, remoteChanges);
	check('sync: a change to this browser\'s own window id isn\'t synced', remoteChanges.quiet, remoteChanges);
	check('sync: a change on another device arrives, keeping this browser\'s window', remoteChanges.renamed.title === 'Renamed there' && remoteChanges.renamed.windowId === 4242 && remoteChanges.renamed.browserSession === 'here', remoteChanges);
	check('sync: a change here goes to the sync area', remoteChanges.pushed.title === 'Renamed here' && remoteChanges.pushed.d === remoteChanges.pushed.me, remoteChanges.pushed);

	const endings = await bg(`
		var out = {};
		// came back on the other device, with "The device I'm using": it's back, so it's history here too
		await chrome.storage.sync.set({'s:fromOther1': {m: Date.now() + 10, d: '${OTHER}', end: {opened: Date.now()}}});
		${settle}
		out.activeEnded = !!(await getSnoozedTabs('fromOther1')).opened;
		// "All my devices": back by itself there, it still comes back here; opened early there, it ends here too
		var o = await getOptions(); o.syncWake = 'all'; await saveOptions(o);
		await chrome.storage.sync.set({'s:allMode1': ${fromOther('allMode1')}, 's:allMode2': ${fromOther('allMode2')}});
		${settle}
		await chrome.storage.sync.set({'s:allMode1': {m: Date.now() + 10, d: '${OTHER}', end: {opened: Date.now()}}, 's:allMode2': {m: Date.now() + 10, d: '${OTHER}', end: {opened: Date.now(), early: true}}});
		${settle}
		out.allStillWaiting = !(await getSnoozedTabs('allMode1')).opened;
		out.allEarlyEnded = !!(await getSnoozedTabs('allMode2')).opened;
		o = await getOptions(); o.syncWake = 'active'; await saveOptions(o);
		// removed here (moved to history), and removed outright
		var tabs = await getSnoozedTabs(), byHand = tabs.find(t => t.url === 'https://example.com/by-hand');
		byHand.opened = Date.now(); byHand.deleted = true;
		var goneId = 'fromOther2';
		await saveTabs(tabs.filter(t => t.id !== goneId));
		${settle}
		var remote = readSyncArea(await chrome.storage.sync.get(null)).entries;
		out.removedEnd = remote[byHand.id] && remote[byHand.id].end;
		out.goneEnd = remote[goneId] && remote[goneId].end;
		return out;`);
	check('sync: a tab back on another device is history here ("The device I\'m using")', endings.activeEnded, endings);
	check('sync: "All my devices": a tab back by itself elsewhere still comes back here', endings.allStillWaiting, endings);
	check('sync: "All my devices": a tab opened early elsewhere ends here too', endings.allEarlyEnded, endings);
	check('sync: removing a snooze here ends it everywhere', endings.removedEnd && endings.removedEnd.deleted === true, endings);
	check('sync: deleting a snooze outright here removes it everywhere', endings.goneEnd && endings.goneEnd.gone === true, endings);

	const big = await bg(`
		var tabs = await getSnoozedTabs();
		var many = [...Array(80)].map((_, i) => ({title: 'A long page title with an emoji 😴 number ' + i, url: 'https://example.com/a/rather/long/path/to/page/' + i + '?utm_source=newsletter&utm_medium=email&utm_campaign=something-long-' + 'x'.repeat(60)}));
		tabs.push({id: 'bigWindow', title: '80 tabs from 1 website', tabs: many, wakeUpTime: Date.now() + 2 * 864e5, timeCreated: Date.now()});
		await saveTabs(tabs);
		${settle}
		var area = await chrome.storage.sync.get(null);
		var keys = Object.keys(area).filter(k => k === 's:bigWindow' || k.startsWith('s:bigWindow:'));
		var largest = Math.max(...keys.map(k => itemBytes(k, area[k])));
		var local = await getSnoozedTabs('bigWindow');
		var roundTrip = canonicalJson(readSyncArea(area).entries.bigWindow.content) === canonicalJson(syncedContent(local));
		// a device that has never seen it
		var state = await getSyncState(); delete state.s.bigWindow; await chrome.storage.local.set({syncState: state});
		await saveTabs((await getSnoozedTabs()).filter(t => t.id !== 'bigWindow'));
		${settle}
		var again = await getSnoozedTabs('bigWindow');
		return {parts: keys.length, largest, limit: SYNC_LIMITS.item, roundTrip, arrived: !!(again && again.tabs && again.tabs.length === 80 && again.tabs[79].title === many[79].title)};`);
	check('sync: a big window is split into items under the per-item limit', big.parts > 1 && big.largest <= big.limit, big);
	check('sync: a big window comes back together whole', big.roundTrip && big.arrived, big);

	const full = await bg(`
		var state = await getSyncState(), limit = SYNC_LIMITS.total;
		SYNC_LIMITS.total = state.bytes + SYNC_HEADROOM + 200;
		var tabs = await getSnoozedTabs();
		tabs.push({id: 'noRoom', title: 'x'.repeat(2000), url: 'https://example.com/no-room', wakeUpTime: Date.now() + 3 * 864e5, timeCreated: Date.now()});
		await saveTabs(tabs);
		${settle}
		var out = {unsynced: (await getSyncState()).unsynced, synced: !!(await chrome.storage.sync.get('s:noRoom'))['s:noRoom'], kept: !!(await getSnoozedTabs('noRoom')).id};
		SYNC_LIMITS.total = limit;
		await runSync();
		out.later = {unsynced: (await getSyncState()).unsynced, synced: !!(await chrome.storage.sync.get('s:noRoom'))['s:noRoom']};
		return out;`);
	check('sync: a snooze that doesn\'t fit stays here, marked not synced', full.unsynced.includes('noRoom') && !full.synced && full.kept, full);
	check('sync: once there\'s room, it syncs', !full.later.unsynced.length && full.later.synced, full);

	const settingsSync = await bg(`
		await chrome.storage.sync.set({'o:weekStart': {m: Date.now() + 20, d: '${OTHER}', v: 3}});
		${settle}
		var out = {weekStart: await getOptions('weekStart'), dayjs: dayjs.Ls.en.weekStart};
		await chrome.storage.sync.set({'o:weekStart': {m: Date.now() + 30, d: '${OTHER}', v: 1}});
		${settle}
		out.back = await getOptions('weekStart');
		return out;`);
	check('sync: a setting changed on another device arrives', settingsSync.weekStart === 3 && settingsSync.dayjs === 3 && settingsSync.back === 1, settingsSync);

	const wake = await bg(`
		var now = Date.now(), due = {id: 'w', wakeUpTime: now - 60e3};
		var ctx = (here, there, extra = {}) => Object.assign({on: true, me: 'A', mode: 'active', idle: 'active', devices: {A: {a: here}, B: {a: there}}}, extra);
		return {
			alone: bringsBackHere(due, {on: true, me: 'A', mode: 'active', idle: 'idle', devices: {A: {a: now}}}, now),
			usedLast: bringsBackHere(due, ctx(now - 1000, now - 5000), now),
			otherUsedLast: bringsBackHere(due, ctx(now - 5000, now - 1000), now),
			idleHere: bringsBackHere(due, ctx(now - 1000, now - 864e5, {idle: 'idle'}), now),
			nobodyLately: bringsBackHere(due, ctx(now - 30 * 60e3, now - 20 * 60e3), now),
			takeover: bringsBackHere({id: 'w', wakeUpTime: now - 4 * 60e3}, ctx(now - 5000, now - 1000), now),
			all: bringsBackHere(due, ctx(now - 5000, now - 1000, {mode: 'all'}), now),
			startup: bringsBackHere({id: 'w', startUp: true, wakeUpTime: now - 10e3}, ctx(now - 5000, now - 1000), now),
		};`);
	check('sync: the only device brings tabs back as before', wake.alone, wake);
	check('sync: the device used most recently brings a tab back', wake.usedLast && !wake.otherUsedLast, wake);
	check('sync: a device nobody is using waits', !wake.idleHere, wake);
	check('sync: the device in use brings it back if the others haven\'t been used lately', wake.nobodyLately, wake);
	check('sync: after a few minutes, any device in use takes over', wake.takeover, wake);
	check('sync: "All my devices" and startup snoozes come back here regardless', wake.all && wake.startup, wake);

	/* ---------- The pages, with the week starting on Monday ---------- */
	for (const page of ['popup.html', 'nap-room.html', 'settings.html', 'rise-and-shine.html']) {
		const {result: {targetId}} = await send('Target.createTarget', {url: `chrome-extension://${extId}/html/${page}`});
		const {result: {sessionId}} = await send('Target.attachToTarget', {targetId, flatten: true});
		await send('Runtime.enable', {}, sessionId);
		await sleep(2000);
		if (page === 'popup.html') {
			const picker = await evalIn(sessionId, `
				const q = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
				const wrap = q('.time-wrapper'), hour = q('.time-wrapper .f-hour'), minute = q('.time-wrapper .f-minute'), submit = q('.submit-btn');
				const day = () => q('.date-display').innerText, at = () => q('.time-display').innerText;
				const type = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})) };
				const key = (el, key, which) => { const e = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}); Object.defineProperty(e, 'which', {value: which}); el.dispatchEvent(e) };
				const stops = s => [...document.querySelectorAll(s + ' button')].filter(b => b.tabIndex === 0 && !b.disabled).length;
				if (new Date().getSeconds() > 50) await wait(11000);	// not across a minute
				q('.custom-choice').click();
				await wait(200);
				const r = {};
				r.opens = document.activeElement === hour && submit.disabled && +hour.value === dayjs().hour() % 12 + (dayjs().hour() % 12 ? 0 : 12) && +minute.value === dayjs().minute();
				r.tabbable = [...wrap.querySelectorAll('.f-hour, .f-minute, .f-am-pm')].every(e => e.tabIndex === 0);
				r.groups = [stops('.date-wrapper .nudges'), stops('.time-wrapper .nudges'), stops('.time-wrapper .time-choices')].join() === '1,1,1';
				q('.nudge[data-value="1440"]').focus(); q('.nudge[data-value="1440"]').click();
				await wait(100);
				r.dayLater = day() === t('popup_tomorrow') && !submit.disabled;
				q('.nudge[data-value="-1440"]').focus(); q('.nudge[data-value="-1440"]').click();
				await wait(100);
				r.backToNow = submit.disabled && document.activeElement === q('.nudge[data-value="1440"]');
				const days = () => [...document.querySelectorAll('.date-wrapper .f-day:not(.f-disabled)')];
				days()[2].click();	// today is the first that can be picked
				await wait(100);
				r.picksDay = day() !== t('popup_right_now') && !submit.disabled && days()[2].classList.contains('selected');
				days()[0].click();
				await wait(100);
				r.picksToday = day() === t('popup_right_now') && submit.disabled;
				q('.nudge[data-value="5"]').focus(); key(document.activeElement, 'ArrowRight', 39);
				r.arrows = document.activeElement === q('.nudge[data-value="60"]') && document.activeElement.tabIndex === 0;
				// half past midnight today has passed (unless it's before then), and Enter moves it to tomorrow
				if (dayjs().hour() > 0) {
					type(hour, '12'); type(minute, '30'); key(minute, 'a', 65);
					await wait(100);
					r.passed = submit.disabled && !q('.make-tomorrow').hidden && minute.value === '30';
					key(minute, 'Enter', 13);
					await wait(100);
					r.tomorrow = day() === t('popup_tomorrow') && at() === '12:30am' && !submit.disabled;
				}
				q('.time-wrapper .time-choice[data-value=morning]').click();
				await wait(100);
				r.morning = !submit.disabled && q('.time-wrapper .time-choice[data-value=morning]').getAttribute('aria-pressed') === 'true';
				document.getElementById('repeat').click();
				await wait(300);
				r.repeat = submit.disabled && document.activeElement.classList.contains('repeat-interval') && day() === t('popup_pick_days');
				q('.day-choice span').click();
				await wait(200);
				r.schedule = !submit.disabled && q('.foot-sub').innerText.startsWith('First back');
				document.getElementById('repeat').click();
				q('.overlay-close-btn').click();
				r.closed = !!q('.special-choices .repeat-choice') && document.activeElement.id === 'custom';
				return r;`);
			for (const [k, name] of Object.entries({opens: 'opens on the time now, on the hour, with Snooze off', tabbable: 'has hour, minute and am/pm in the Tab order', groups: 'has one Tab stop in each set of buttons',
				dayLater: '+1 day turns Snooze on', backToNow: '-1 day goes back to now, and focus moves to a button that works', picksDay: 'clicking a day in the calendar picks it and turns Snooze on', picksToday: 'clicking today goes back to now',
				arrows: 'the arrows move inside a set of buttons',
				passed: 'keeps a typed time that has passed', tomorrow: 'Enter moves a passed time to tomorrow', morning: 'Morning can always be picked',
				repeat: 'R goes to the schedule, with nothing picked', schedule: 'a weekday turns Snooze on and says when it\'s first back', closed: 'closing puts Repeat back'}))
				if (k in picker || !['passed', 'tomorrow'].includes(k)) check(`Choose a time: ${name}`, picker[k], picker);
		}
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
			const syncShown = await evalIn(sessionId, `return {on: document.querySelector('.seg[data-for=syncOn] [aria-pressed=true]')?.dataset.value,
				wake: document.querySelector('.seg[data-for=syncWake] [aria-pressed=true]')?.dataset.value, name: document.getElementById('deviceName').value,
				fields: [...document.querySelectorAll('#sync .sync-on')].every(f => !f.hidden), status: document.getElementById('sync-status').innerText,
				devices: document.getElementById('sync-devices').innerText}`);
			check('Settings shows Sync: on, the device\'s name, what\'s used and the other device', syncShown.on === 'on' && syncShown.wake === 'active' && syncShown.name === 'Test laptop' && syncShown.fields && /KB of the 100 KB/.test(syncShown.status) && syncShown.devices.includes('Firefox on Mac'), syncShown);
		}
		if (page === 'nap-room.html') {
			const label = await evalIn(sessionId, `return [...document.querySelectorAll('.card .meta')].map(m => m.innerText).filter(t => t.includes('from Firefox on Mac')).length`);
			check('Snoozed tabs says which device a snooze came from', label > 0, label);
		}
	}

	/* ---------- Back on time, with tabs whose titles are far too long ---------- */
	{
		await bg(`var now = Date.now(), title = 'A page title that goes on for much longer than any tab has room for '.repeat(4);
			await saveTab({id: 'longTitles', title: '30 tabs', wakeUpTime: now, opened: now, timeCreated: now - 864e5,
				tabs: Array.from({length: 30}, (_, i) => ({title: i + ' ' + title, url: 'https://example.com/' + i}))});
			return true`);
		const {result: {targetId}} = await send('Target.createTarget', {url: `chrome-extension://${extId}/html/rise-and-shine.html#longTitles`});
		const {result: {sessionId}} = await send('Target.attachToTarget', {targetId, flatten: true});
		await send('Runtime.enable', {}, sessionId);
		await sleep(2000);
		for (const width of [1280, 500]) {
			await send('Emulation.setDeviceMetricsOverride', {width, height: 800, deviceScaleFactor: 1, mobile: false}, sessionId);
			const page = await evalIn(sessionId, `var d = document.documentElement; return {tabs: document.querySelectorAll('.tab').length, content: d.scrollWidth, room: d.clientWidth}`);
			check(`Back on time doesn't scroll sideways when titles are long (${width}px)`, page.tabs === 30 && page.content <= page.room, page);
		}
		await send('Target.closeTarget', {targetId});
		await bg(`await saveTabs((await getSnoozedTabs()).filter(t => t.id !== 'longTitles')); return true`);
	}

	const off = await bg(`
		var before = (await getSnoozedTabs()).length;
		await turnSyncOff(true);
		await new Promise(r => setTimeout(r, 1500));
		return {area: Object.keys(await chrome.storage.sync.get(null)).length, kept: (await getSnoozedTabs()).length === before, on: (await getSyncConfig()).on, tick: !!(await chrome.alarms.get('syncTick'))};`);
	check('sync: "Turn off and remove" empties the sync area and keeps the snoozes here', off.area === 0 && off.kept && !off.on && !off.tick, off);

	/* ---------- Toolbar icon on dark themes ---------- */
	const icon = await bg(`
		var set = [], real = chrome.action.setIcon;
		chrome.action.setIcon = async o => { set.push(o.path) };
		await checkToolbarTheme();
		chrome.action.setIcon = real;
		var dark = true, light = true;
		try { await chrome.action.setIcon({path: toolbarIcons(true)}) } catch (e) { dark = e.message }
		try { await chrome.action.setIcon({path: toolbarIcons(false)}) } catch (e) { light = e.message }
		await new Promise(r => setTimeout(r, 1500));
		return {set, dark, light, open: (await chrome.runtime.getContexts({contextTypes: ['OFFSCREEN_DOCUMENT']})).length};`);
	check('the background asks the offscreen document for the colour scheme and sets the toolbar icon (light here)', icon.set.length === 1 && icon.set[0][16] === '/icons/ext-icon-16.png', icon);
	check('the light and dark toolbar icons both load', icon.dark === true && icon.light === true, icon);
	check('the offscreen document closes itself after answering', icon.open === 0, icon);
	await sleep(500);
	check('no errors in the pages or the service worker', errors.length === 0, errors);
} catch (e) {
	console.error('FAIL the tests stopped:', e.message);
	failures++;
}

console.log(failures ? `\n${failures} failed, ${passes} passed` : `\nAll ${passes} passed`);
await finish(failures ? 1 : 0);
