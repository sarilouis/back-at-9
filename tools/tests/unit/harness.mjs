// Loads the extension's scripts into a sandbox, as the browser would, with an in-memory chrome.* and a clock the
// tests set. No browser and nothing to install: the scripts run as they are in the repository.
//
//   const ext = load({now: '2026-12-16T10:00'});      // common.js, sync.js and rail.js
//   ext.dayjs(), ext.getChoices(), ext.chrome.storage.local ...
//
// Options:
//   now:      the time the sandbox's clock is stopped at (anything Date takes). ext.setNow() moves it.
//   scripts:  which scripts to load after dayjs (default: common.js, sync.js, rail.js)
//   local:    what chrome.storage.local starts with
//   sync:     a SyncArea to share with other sandboxes (two "devices" on one account); a fresh one by default
//   browser:  'chrome' (default) or 'firefox', for navigator.userAgent
//   answers:  what other chrome.* calls answer, e.g. {'windows.getAll': [...]}; an Error makes the call fail
//
// Every chrome.* call the fake doesn't implement resolves to undefined and is recorded in ext.calls, e.g.
// ext.calls.filter(c => c.api === 'tabs.create').
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SCRIPTS = path.resolve(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1'), '..', '..', '..', 'scripts');
const read = name => fs.readFileSync(path.join(SCRIPTS, name), 'utf-8');
const LOCALES = path.join(SCRIPTS, '..', '_locales');
const readMessages = l => { try { return JSON.parse(fs.readFileSync(path.join(LOCALES, l, 'messages.json'), 'utf-8')) } catch { return {} } };
// chrome.i18n.getMessage as the browsers do it: the language, then its base language, then default_locale (en);
// $name$ placeholders, whose content holds $1…$9; $$ is a dollar sign
export function i18n(locale = 'en') {
	const tried = [locale.replace('-', '_'), locale.split(/[-_]/)[0], 'en'].map(readMessages);
	return {
		getUILanguage: () => locale,
		getMessage(key, subs = []) {
			if (key === '@@bidi_dir') return /^(ar|fa|he|ur)\b/.test(locale) ? 'rtl' : 'ltr';
			const found = tried.map(m => Object.entries(m).find(([k]) => k.toLowerCase() === key.toLowerCase())).find(Boolean);
			if (!found) return '';
			const {message, placeholders = {}} = found[1];
			subs = [].concat(subs ?? []).map(String);
			const fill = s => s.replace(/\$(\d)/g, (_, n) => subs[n - 1] ?? '');
			const lower = Object.fromEntries(Object.entries(placeholders).map(([k, v]) => [k.toLowerCase(), fill(v.content)]));
			return message.replace(/\$(\w+)\$/g, (m, name) => lower[name.toLowerCase()] ?? m).replace(/\$\$/g, '$');
		},
	};
}
const clone = v => v === undefined ? undefined : structuredClone(v);

const USER_AGENTS = {
	chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
	firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
};

// A storage area with chrome.storage's interface: callbacks or promises, change events, copies in and out
class Area {
	constructor(name, data = {}) { this.name = name; this.data = clone(data); this.listeners = new Set(); }
	_reply(value, cb) { if (cb) { queueMicrotask(() => cb(value)); return undefined } return Promise.resolve(value) }
	get(keys, cb) {
		if (typeof keys === 'function') { cb = keys; keys = null }
		var out = {};
		if (keys === null || keys === undefined) out = clone(this.data);
		else if (typeof keys === 'string') { if (keys in this.data) out[keys] = clone(this.data[keys]) }
		else if (Array.isArray(keys)) keys.forEach(k => { if (k in this.data) out[k] = clone(this.data[k]) });
		else Object.entries(keys).forEach(([k, d]) => out[k] = k in this.data ? clone(this.data[k]) : d);
		return this._reply(out, cb);
	}
	set(items, cb) {
		var changes = {};
		for (var [k, v] of Object.entries(items)) {
			changes[k] = {oldValue: clone(this.data[k]), newValue: clone(v)};
			this.data[k] = clone(v);
		}
		this._emit(changes);
		return this._reply(undefined, cb);
	}
	remove(keys, cb) {
		var changes = {};
		[].concat(keys).forEach(k => { if (k in this.data) { changes[k] = {oldValue: this.data[k]}; delete this.data[k] } });
		this._emit(changes);
		return this._reply(undefined, cb);
	}
	clear(cb) { return this.remove(Object.keys(this.data), cb) }
	_emit(changes) { if (Object.keys(changes).length) this.listeners.forEach(l => l(clone(changes), this.name)) }
}

// The sync area several sandboxes can share, with chrome.storage.sync's limits
export class SyncArea extends Area {
	constructor(data) { super('sync', data); this.QUOTA_BYTES = 102400; this.QUOTA_BYTES_PER_ITEM = 8192; this.MAX_ITEMS = 512; this.failNext = null; }
	set(items, cb) {
		if (this.failNext) { var e = this.failNext; this.failNext = null; return Promise.reject(new Error(e)) }
		return super.set(items, cb);
	}
}

export function load({now = '2026-12-16T10:00:00', scripts = ['common.js', 'sync.js', 'rail.js'], local = {}, sync = new SyncArea(), browser = 'chrome', locale = 'en', answers = {}} = {}) {
	const calls = [];
	const clock = {t: new Date(now).getTime()};
	const localArea = new Area('local', local), sessionArea = new Area('session');
	const onChanged = new Set();
	for (const a of [localArea, sync, sessionArea]) a.listeners.add((c, n) => onChanged.forEach(l => l(c, n)));

	const event = api => ({addListener: l => calls.push({api: api + '.addListener', args: [l]}), removeListener() {}, hasListener: () => false});
	// what the APIs the fake doesn't have answer: one focused window with no tabs; everything else is undefined
	const ANSWERS = {'windows.getAll': [{id: 1, type: 'normal', focused: true, incognito: false}], 'windows.create': {id: 2, tabs: [{id: 20}]}, 'tabs.query': [], 'commands.getAll': [], ...answers};
	// any API the fake doesn't have: records the call and answers, by callback or promise; its events accept listeners
	const stub = (api) => new Proxy(function () {}, {
		get: (_, prop) => {
			if (prop === 'then') return undefined;
			if (/^on[A-Z]/.test(prop)) return event(`${api}.${prop}`);
			return stub(`${api}.${String(prop)}`);
		},
		apply: (_, __, args) => {
			calls.push({api, args});
			if (ANSWERS[api] instanceof Error) return Promise.reject(ANSWERS[api]);
			const answer = clone(ANSWERS[api]);
			if (typeof args.at(-1) === 'function') { const cb = args.at(-1); queueMicrotask(() => cb(answer)); return undefined }
			return Promise.resolve(answer);
		},
	});
	const storage = {
		local: localArea, sync, session: sessionArea,
		onChanged: {addListener: l => onChanged.add(l), removeListener: l => onChanged.delete(l)},
	};
	const manifest = JSON.parse(fs.readFileSync(path.join(SCRIPTS, '..', 'manifest.json'), 'utf-8'));
	const runtime = {
		getManifest: () => clone(manifest),
		getURL: p => `chrome-extension://testid/${String(p).replace(/^\//, '')}`,
		getPlatformInfo: async () => ({os: 'win'}),
		id: 'testid',
	};
	const i18nArea = i18n(locale);
	const chrome = new Proxy({}, {
		get: (_, prop) => {
			if (prop === 'storage') return storage;
			if (prop === 'runtime') return new Proxy(runtime, {get: (r, p) => p in r ? r[p] : stub('runtime')[p]});
			if (prop === 'i18n') return i18nArea;
			if (prop === 'extension') return {isAllowedIncognitoAccess: cb => cb(false)};
			return stub(String(prop));
		},
	});

	const context = vm.createContext({
		chrome, browser: chrome,
		navigator: {userAgent: USER_AGENTS[browser]},
		console: {log() {}, info() {}, warn() {}, error: (...a) => calls.push({api: 'console.error', args: a})},
		// the background keeps timers going (debounces, retries): they mustn't keep the test run open
		setTimeout: (...a) => setTimeout(...a).unref(), setInterval: (...a) => setInterval(...a).unref(),
		clearTimeout, clearInterval, queueMicrotask, structuredClone,
		TextEncoder, URL, URLSearchParams, Blob, Intl,
	});
	context.globalThis = context;
	context.self = context;
	// a Date whose "now" is the test's clock; everything else is the real Date
	vm.runInContext(`(() => {
		const Real = Date;
		class FakeDate extends Real {
			constructor(...a) { super(...(a.length ? a : [__clock.t])) }
			static now() { return __clock.t }
		}
		globalThis.Date = FakeDate;
	})()`, Object.assign(context, {__clock: clock}));
	vm.runInContext(read('dayjs.min.js'), context, {filename: 'dayjs.min.js'});
	for (const s of scripts) vm.runInContext(read(s), context, {filename: s});

	return new Proxy(context, {
		get: (ctx, prop) => {
			if (prop === 'calls') return calls;
			if (prop === 'clock') return clock;
			if (prop === 'setNow') return t => { clock.t = new Date(t).getTime() };
			// run an expression in the sandbox, for its `const` declarations (DEFAULT_OPTIONS, ...)
			if (prop === 'run') return code => vm.runInContext(code, ctx);
			return ctx[prop];
		},
	});
}

// Settles the promises the scripts start at load (WEEK_START_READY, ...)
export const settle = () => new Promise(r => setTimeout(r, 0));
// dayjs objects from the sandbox, compared as "ddd D MMM HH:mm" strings
export const fmt = d => d.format('ddd D MMM HH:mm');
