// Store screenshots: load the built extension in headless Chrome, visit the sites in store-data.part so the browser
// caches their icons, seed made-up snoozed tabs, capture the pages, then compose the 1280x800 store images and the
// 440x280 tile into store/. Needs Node 22 or later, Chrome, and internet access (for the site icons).
//
//   python build.py
//   (unzip build/back-at-9-*-chrome.zip into a folder)
//   node tools/store-screenshots/shoot-store.mjs <unzipped build folder> [path to chrome.exe]
//
// Chrome no longer accepts --load-extension, so the extension is loaded through the DevTools Extensions domain.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const REPO = path.resolve(DIR, '..', '..');
const EXT = path.resolve(process.argv[2]);
const BROWSER = process.argv[3] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'back-at-9-store-'));
const RAW = path.join(WORK, 'raw'); fs.mkdirSync(RAW, {recursive: true});
const OUT = path.join(REPO, 'store');
const PORT = 9341;
// the pages run in a time zone where it's mid-afternoon, so the images look the same whatever time this is run
const offset = ((15 - new Date().getUTCHours() + 36) % 24) - 12;
const ZONE = `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;	// these names have the sign reversed
const sleep = ms => new Promise(r => setTimeout(r, ms));

const prof = path.join(WORK, 'profile');
const br = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`,
	'--no-first-run', '--window-size=1280,800',
	'--hide-scrollbars', '--enable-unsafe-extension-debugging', '--lang=en-US', '--disable-features=DisableLoadExtensionCommandLineSwitch'], {stdio: 'ignore'});

let ver;
for (let i = 0; i < 50 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); } }
console.log(ver.Browser);
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let nid = 0; const pending = new Map(); const errors = [];
ws.onmessage = m => {
	const d = JSON.parse(m.data);
	if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
	if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
	if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' '));
};
const send = (method, params = {}, sessionId) => new Promise(r => { const id = ++nid; pending.set(id, r); ws.send(JSON.stringify({id, method, params, sessionId})); });

let extId;
{ const r = await send('Extensions.loadUnpacked', {path: EXT}); console.log('loadUnpacked', JSON.stringify(r.result || r.error)); if (r.result) extId = r.result.id; }
for (let i = 0; i < 50 && !extId; i++) {
	const {result} = await send('Target.getTargets');
	const sw = result.targetInfos.find(t => t.url.startsWith('chrome-extension://') && t.url.endsWith('/scripts/service-worker.js'));
	if (sw) extId = new URL(sw.url).host; else await sleep(200);
}
if (!extId) { console.log('extension did not load'); br.kill(); process.exit(1); }
console.log('extension', extId);

async function open(url, {w = 1280, h = 800, dpr = 1, background = false, wait = 1500, ext = true} = {}) {
	const {result: {targetId}} = await send('Target.createTarget', {url: 'about:blank', background});
	const {result: {sessionId}} = await send('Target.attachToTarget', {targetId, flatten: true});
	if (ext) await send('Runtime.enable', {}, sessionId);
	await send('Page.enable', {}, sessionId);
	await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: dpr, mobile: false}, sessionId);
	await send('Emulation.setTimezoneOverride', {timezoneId: ZONE}, sessionId);
	await send('Page.navigate', {url}, sessionId);
	await sleep(wait);
	return {targetId, sessionId};
}
const close = s => send('Target.closeTarget', {targetId: s.targetId});
const evalIn = async (s, expr) => (await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true}, s.sessionId)).result;
async function shot(s, file, full = false) {
	// the pages keep room for a scrollbar (scrollbar-gutter in common.css); headless Chrome hides scrollbars but keeps the room, an empty strip
	await evalIn(s, `document.documentElement.style.scrollbarGutter = 'auto'; new Promise(r => setTimeout(r, 100))`);	// a timer: background tabs (the popup) don't run animation frames
	let clip;
	if (full) { const {result} = await send('Page.getLayoutMetrics', {}, s.sessionId); const c = result.cssContentSize; clip = {x: 0, y: 0, width: c.width, height: c.height, scale: 1}; }
	const {result} = await send('Page.captureScreenshot', {format: 'png', ...(clip ? {clip, captureBeyondViewport: true} : {})}, s.sessionId);
	fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
	console.log('shot', path.basename(file), errors.length ? 'ERRORS: ' + errors.splice(0).join(' | ') : '');
}

// 1. visit every site in the data so the browser's own icon cache has them
const data = fs.readFileSync(path.join(DIR, 'store-data.part'), 'utf8');
const FRONT = 'https://en.wikipedia.org/wiki/Procrastination';
const urls = [...new Set([FRONT, ...[...data.matchAll(/'(https:\/\/[^']+)'/g)].map(m => m[1])])];
for (let i = 0; i < urls.length; i += 6) {
	const batch = await Promise.all(urls.slice(i, i + 6).map(u => open(u, {wait: 0, background: true, ext: false})));
	await sleep(7000);
	for (const b of batch) await close(b);
}
console.log('visited', urls.length, 'sites');
errors.splice(0);

// 2. seed tidy fake data
const base = `chrome-extension://${extId}/html/`;
const seed = `(async () => { var N = Date.now(), H = 3600e3, D = 24 * H, M = 60e3;
	var sod = (o = 0) => { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + o * D; };
	var at = (day, h, m = 0) => sod(day) + h * H + m * M;
	// the next of these weekdays (Sunday is 0) at this hour
	var next = (days, h) => { var d = 0; while (at(d, h) <= N || !days.includes(new Date(sod(d)).getDay())) d++; return at(d, h); };
	var id = (() => { var i = 0; return () => 'e' + (++i); })();
	var tab = (title, url, w, extra = {}) => Object.assign({id: id(), title, url, wakeUpTime: w, timeCreated: N - (2 + (title.length % 50)) * H}, extra);
	${data}
	await chrome.storage.local.set({snoozed: S.concat(hist)});
	var o = (await chrome.storage.local.get('snoozedOptions')).snoozedOptions || {};
	o.theme = THEME; await chrome.storage.local.set({snoozedOptions: o});
	localStorage.removeItem('napDensity');
	return S.length + hist.length; })()`;

// close the blank tab the browser starts with
for (const t of (await send('Target.getTargets')).result.targetInfos) if (t.type === 'page') await send('Target.closeTarget', {targetId: t.targetId});
let setup = await open(base + 'settings.html');
for (const theme of ['light', 'dark']) {
	console.log('seeded', JSON.stringify(await evalIn(setup, seed.replace('THEME', `'${theme}'`))), theme);
	const t = theme === 'dark' ? '-dark' : '';
	const nap = await open(base + 'nap-room.html', {wait: 2500}); await shot(nap, path.join(RAW, 'snoozed' + t + '.png'));
	const st = await open(base + 'settings.html', {wait: 2000}); await shot(st, path.join(RAW, 'settings' + t + '.png'));
	await close(setup); await close(nap); await close(st);
	const others = [];
	for (const u of ['https://github.com/pulls', 'https://news.ycombinator.com/', 'https://www.theguardian.com/news/series/the-long-read']) others.push(await open(u, {wait: 5000, ext: false}));
	const page = await open(FRONT, {wait: 3000, ext: false});
	const pop = await open(base + 'popup.html', {w: 580, h: 400, dpr: 2, background: true, wait: 2500}); await shot(pop, path.join(RAW, 'popup' + t + '.png'), true);
	for (const s of [page, pop, ...others]) await close(s);
	setup = await open(base + 'settings.html');
}
await evalIn(setup, `(async () => { var o = (await chrome.storage.local.get('snoozedOptions')).snoozedOptions; o.theme = 'light'; await chrome.storage.local.set({snoozedOptions: o}); })()`);

// 3. compose the store images from compose.html
fs.copyFileSync(path.join(RAW, 'snoozed.png'), path.join(OUT, 'screenshot-2-snoozed-tabs.png'));
fs.copyFileSync(path.join(RAW, 'snoozed-dark.png'), path.join(OUT, 'screenshot-3-snoozed-tabs-dark.png'));
fs.copyFileSync(path.join(RAW, 'settings-dark.png'), path.join(OUT, 'screenshot-4-settings-dark.png'));
for (const f of ['screenshot-1-popup', 'promo-tile-440x280']) {
	const tile = f.startsWith('promo');
	const slash = p => p.replace(/\\/g, '/');
	const url = 'file:///' + slash(path.join(DIR, 'compose.html')) + `?shot=${f}&repo=${encodeURIComponent(slash(REPO))}&popup=${encodeURIComponent(slash(path.join(RAW, 'popup.png')))}`;
	const s = await open(url, {w: tile ? 440 : 1280, h: tile ? 280 : 800, wait: 1500, ext: false});
	await shot(s, path.join(OUT, f + '.png'));
	await close(s);
}
ws.close(); br.kill();
console.log('store images written to', OUT, '- working files in', WORK);
