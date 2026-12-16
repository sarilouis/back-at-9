/*	SYNC (Settings › Sync): snoozed tabs and settings shared between your browsers through the browser's own sync
	(chrome.storage.sync: your Google, Microsoft or Firefox account). There is no Back at 9 server.

	Local storage stays the only thing the pages read and write ('snoozed', 'snoozedOptions'). The background mirrors
	it to the sync area and back with syncNow(), which compares the three: this browser's data, the sync area, and
	syncState, what the two last agreed on. Whatever changed since then wins; when both changed, this browser's change
	wins, being the newer.

	The sync area:
	  s:<id>          a waiting snooze: {m, d, n, p}. m: when it last changed, d: the device that changed it,
	                  p: the snooze as JSON, or the first part of it; n: the number of parts
	  s:<id>:<2..n>   the other parts of a big one (a window of many tabs): {m, p}, with the same m as the first
	  s:<id>          or a snooze that has ended: {m, d, end: {opened, early?, deleted?, gone?}}. Kept for
	                  SYNC_END_KEPT_DAYS so devices that were off hear about it. early: opened by hand before its time;
	                  deleted: removed to history; gone: removed outright
	  o:<key>         a setting: {m, d, v}
	  d:<device>      a device: {n: its name, a: when it was last in use}

	Only waiting snoozes sync: history stays on each device, and so do private-window snoozes.
	This browser only: syncConfig {on, device, name} and syncState {s: {id: {m, h}}, o: {key: {m, h}}, unsynced, ...}
	(h: a hash of what was synced; null once a snooze has ended). */

// chrome.storage.sync's limits (the same in Firefox). Kept in an object so the tests can make them smaller.
var SYNC_LIMITS = {
	item: (chrome.storage.sync && chrome.storage.sync.QUOTA_BYTES_PER_ITEM) || 8192,
	total: (chrome.storage.sync && chrome.storage.sync.QUOTA_BYTES) || 102400,
	items: (chrome.storage.sync && chrome.storage.sync.MAX_ITEMS) || 512,
};
var SYNC_HEADROOM = 1024;					// bytes left free, so settings and device records always fit
var SYNC_END_KEPT_DAYS = 30;
var SYNC_DEVICE_KEPT_DAYS = 60;
var SYNC_IN_USE_MINUTES = 10;				// a device counts as in use if it was active this recently
var SYNC_TAKEOVER_MINUTES = 3;				// how long the device in use has to bring a tab back before another one does
var SYNC_HEARTBEAT_MINUTES = 4;
// settings that belong to this device (DEVICE_SETTINGS: automatic backups need this browser's downloads permission)
var isSyncedOption = key => !DEVICE_SETTINGS.includes(key);

var syncAvailable = _ => getBrowser() !== 'safari' && !!chrome.storage.sync;

/*	THIS DEVICE 	*/
async function getSyncConfig() {
	var p = await chrome.storage.local.get('syncConfig');
	var c = p.syncConfig || {};
	if (!c.device) {
		c = Object.assign({on: false, device: getRandomId(), name: await defaultDeviceName()}, c);
		await chrome.storage.local.set({syncConfig: c});
	}
	return c;
}
async function setSyncConfig(changes) {
	var c = Object.assign(await getSyncConfig(), changes);
	await chrome.storage.local.set({syncConfig: c});
	return c;
}
var OS_NAMES = {win: 'Windows', mac: 'Mac', linux: 'Linux', cros: 'ChromeOS', android: 'Android', openbsd: 'OpenBSD', fuchsia: 'Fuchsia'};
async function defaultDeviceName() {
	var os;
	try { os = OS_NAMES[(await chrome.runtime.getPlatformInfo()).os] } catch (e) {}
	return os ? t('sync_device_name', getBrowserName(), os) : getBrowserName();
}
async function getSyncState() {
	var p = await chrome.storage.local.get('syncState');
	return Object.assign({s: {}, o: {}, unsynced: []}, p.syncState);
}
// The devices that share snoozes, from the sync area: {id: {n: name, a: last in use}}
async function getSyncDevices() {
	if (!syncAvailable()) return {};
	var all = await chrome.storage.sync.get(null);
	return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('d:')).map(([k, v]) => [k.slice(2), v]));
}
// What the pages need to label snoozes: whether sync is on, this device, the others' names, snoozes that didn't fit
async function getSyncView() {
	if (!syncAvailable()) return {on: false, names: {}, unsynced: []};
	var [config, state, devices] = await Promise.all([getSyncConfig(), getSyncState(), getSyncDevices()]);
	var names = Object.fromEntries(Object.entries(devices).map(([id, d]) => [id, d.n]));
	return {on: !!config.on, me: config.device, names, unsynced: config.on ? state.unsynced : []};
}

/*	WHAT SYNCS 	*/
// Window ids and the browser session only mean something in this browser
var SYNC_LOCAL_FIELDS = ['windowId', 'browserSession'];
var isStartupEntry = t => !!(t.startUp || (t.repeat && t.repeat.type === 'startup'));
var isSyncable = t => !!(t && t.id && !t.opened && !t.incognito);
// The part of a waiting snooze that syncs. A startup snooze's time is this browser's own: it becomes due when this
// browser starts, which must not make it due everywhere.
function syncedContent(t) {
	var c = Object.assign({}, t);
	SYNC_LOCAL_FIELDS.concat('opened', 'deleted').forEach(k => delete c[k]);
	if (isStartupEntry(t)) delete c.wakeUpTime;
	return c;
}
// A snooze from the sync area, keeping what this browser knew about its window and startup time
function fromSynced(content, local) {
	var t = Object.assign({}, content);
	var waiting = local && !local.opened ? local : null;
	if (waiting) SYNC_LOCAL_FIELDS.forEach(k => { if (waiting[k] !== undefined) t[k] = waiting[k] });
	if (isStartupEntry(t)) t.wakeUpTime = waiting && isStartupEntry(waiting) && waiting.wakeUpTime ? waiting.wakeUpTime : dayjs().add(20, 'y').valueOf();
	return t;
}

// The same value always gives the same text, whatever order its keys were set in
function canonicalJson(v) {
	if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
	if (v && typeof v === 'object') return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
	return v === undefined ? 'null' : JSON.stringify(v);
}
function syncHash(v) {
	var s = canonicalJson(v), h = 0x811c9dc5;
	for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
	return (h >>> 0).toString(36) + '.' + s.length.toString(36);
}
var byteLength = s => new TextEncoder().encode(s).length;
// how chrome.storage.sync counts an item: its key and its value as JSON
var itemBytes = (key, value) => byteLength(key) + byteLength(JSON.stringify(value));

/*	BIG SNOOZES: split across items, each under the per-item limit 	*/
function splitIntoItems(id, json, m, d) {
	var room = SYNC_LIMITS.item - 160, parts = [], rest = json;
	while (rest.length) {
		// the longest start of rest that fits, as JSON
		var lo = 1, hi = rest.length;
		while (lo < hi) {
			var mid = Math.ceil((lo + hi) / 2);
			if (byteLength(JSON.stringify(rest.slice(0, mid))) <= room) lo = mid; else hi = mid - 1;
		}
		// don't split an emoji or other character made of two halves
		var code = rest.charCodeAt(lo - 1);
		if (lo > 1 && lo < rest.length && code >= 0xD800 && code <= 0xDBFF) lo--;
		parts.push(rest.slice(0, lo));
		rest = rest.slice(lo);
	}
	var items = {[`s:${id}`]: {m, d, n: parts.length, p: parts[0] || ''}};
	parts.slice(1).forEach((p, i) => items[`s:${id}:${i + 2}`] = {m, d, p});
	return items;
}

// The sync area as snoozes, settings and devices. A snooze whose parts haven't all arrived yet is marked broken.
function readSyncArea(all) {
	var entries = {}, options = {}, devices = {}, parts = {};
	for (var [key, value] of Object.entries(all)) {
		if (!value || typeof value !== 'object') continue;
		if (key.startsWith('o:')) options[key.slice(2)] = value;
		else if (key.startsWith('d:')) devices[key.slice(2)] = value;
		else if (key.startsWith('s:')) {
			var part = key.match(/^s:(.+):(\d+)$/);
			if (part && all[`s:${part[1]}`]) (parts[part[1]] = parts[part[1]] || {})[part[2]] = value;
			else entries[key.slice(2)] = {head: value};
		}
	}
	for (var [id, e] of Object.entries(entries)) {
		var head = e.head, extra = parts[id] || {};
		var out = {m: head.m, d: head.d, keys: [`s:${id}`].concat(Object.keys(extra).map(n => `s:${id}:${n}`))};
		if (head.end) out.end = head.end;
		else {
			var text = head.p || '';
			for (var n = 2; n <= (head.n || 1); n++) {
				if (!extra[n] || extra[n].m !== head.m) { out.broken = true; break }
				text += extra[n].p;
			}
			if (!out.broken) try { out.content = JSON.parse(text) } catch (err) { out.broken = true }
		}
		entries[id] = out;
	}
	return {entries, options, devices};
}

/*	SYNCING 	*/
var syncQueue = Promise.resolve(), syncTimer;
// Changes come in bursts (snoozing a few tabs, the parts of a window arriving), so wait for a quiet moment
function scheduleSync(delay = 1500) {
	clearTimeout(syncTimer);
	syncTimer = setTimeout(runSync, delay);
}
// one at a time: a second run waits for the first
function runSync() {
	return syncQueue = syncQueue.catch(_ => {}).then(syncNow).catch(e => console.error('Sync failed', e));
}

async function syncNow() {
	if (!syncAvailable()) return;
	var config = await getSyncConfig();
	if (!config.on) return;
	var me = config.device, now = Date.now();
	var all = await chrome.storage.sync.get(null);
	var remote = readSyncArea(all);
	var state = await getSyncState();
	var options = await getOptions() || {};
	var tabs = await getSnoozedTabs() || [];
	var writes = {}, removals = new Set(), localTabs = new Map(), localOptions = {}, removedOptions = new Set();

	/* Settings, first: whether tabs come back on one device or all of them is one of them.
	   A setting removed here (Reset settings removes the custom snooze options) syncs as {removed: true}. */
	var keys = new Set(Object.keys(options).concat(Object.keys(remote.options), Object.keys(state.o)).filter(isSyncedOption));
	for (var key of keys) {
		var L = options[key], S = state.o[key], R = remote.options[key];
		var h = L === undefined ? null : syncHash(L);
		// Never synced from here: the settings already synced win, so a browser joining takes your other devices' settings
		if (R && (!S || (R.m !== S.m && S.h === h))) {
			if (R.removed) { if (L !== undefined) removedOptions.add(key) }
			else localOptions[key] = R.v;
			state.o[key] = {m: R.m, h: R.removed ? null : syncHash(R.v)};
		} else if (!S || S.h !== h || !R) {
			// changed here, or the sync area was cleared: put it there again
			if (L !== undefined) writes[`o:${key}`] = {m: now, d: me, v: L};
			else if (R && !R.removed) writes[`o:${key}`] = {m: now, d: me, removed: true};
			if (L !== undefined || R) state.o[key] = {m: now, h};
			else delete state.o[key];
		}
	}
	var mode = ('syncWake' in localOptions ? localOptions.syncWake : options.syncWake) || DEFAULT_OPTIONS.syncWake;

	/* Snoozes */
	var pushes = [];
	var push = t => {
		if (!t.device) { t = Object.assign({}, t, {device: me}); localTabs.set(t.id, t) }
		var content = syncedContent(t);
		pushes.push({id: t.id, wakeUpTime: t.wakeUpTime || 0, items: splitIntoItems(t.id, JSON.stringify(content), now, me), state: {m: now, h: syncHash(content)}});
	};
	var pushEnd = (id, end) => {
		writes[`s:${id}`] = {m: now, d: me, end};
		state.s[id] = {m: now, h: null};
	};
	var pull = (id, R, L) => {
		var t = fromSynced(R.content, L);
		localTabs.set(id, t);
		state.s[id] = {m: R.m, h: syncHash(syncedContent(t))};
	};
	// how a snooze ended here: opened by hand before its time (early), or removed (deleted)
	var endOf = t => ({opened: t.opened, ...t.deleted ? {deleted: true} : {}, ...t.opened < (t.wakeUpTime || 0) ? {early: true} : {}});
	var editedAt = t => Math.max(t.timeCreated || 0, t.modifiedTime || 0);
	var isDue = t => !t.paused && t.wakeUpTime && t.wakeUpTime <= now;
	// With "All my devices", a snooze that came back by itself on another device still comes back here.
	// Opened early, removed or deleted there: that was you, so it ends here too.
	var stillComesBackHere = (end, t) => mode === 'all' && !end.gone && !end.deleted && !end.early && !t.repeat;

	var localById = new Map(tabs.filter(t => t && t.id).map(t => [t.id, t]));
	var ids = new Set([...localById.keys()].filter(id => isSyncable(localById.get(id)) || state.s[id]).concat(Object.keys(remote.entries), Object.keys(state.s)));
	for (var id of ids) {
		var L = localById.get(id), S = state.s[id], R = remote.entries[id];
		if (L && L.incognito) continue;					// private snoozes stay on this device
		if (R && R.broken) continue;					// still arriving: the next run has it

		if (L && !L.opened) {
			var h = syncHash(syncedContent(L)), changedHere = !S || S.h !== h;
			if (R && R.end) {
				if (S && S.m === R.m) { if (changedHere) push(L); continue }		// snoozed again since it ended
				if (changedHere && editedAt(L) > R.m) { push(L); continue }		// snoozed or edited here after it ended there
				if (R.end.gone) { localTabs.set(id, null); delete state.s[id]; continue }
				if (stillComesBackHere(R.end, L)) { state.s[id] = {m: R.m, h}; continue }
				localTabs.set(id, Object.assign({}, L, {opened: R.end.opened}, R.end.deleted ? {deleted: true} : {}));
				state.s[id] = {m: R.m, h: null};
				continue;
			}
			if (R) {
				if (syncHash(R.content) === h) { state.s[id] = {m: R.m, h}; continue }
				if (!S) { editedAt(L) > R.m ? push(L) : pull(id, R, L); continue }	// first sync of a snooze both have
				if (R.m !== S.m && !changedHere) {
					// "All my devices": a snooze that's due here comes back here first, then takes the change
					if (!(mode === 'all' && isDue(L))) pull(id, R, L);
					continue;
				}
				if (changedHere) push(L);
				continue;
			}
			push(L);
			continue;
		}

		if (L) {	// in history here
			if (R && !R.end && (!S || R.m !== S.m)) {
				// waiting there: snoozed again there after it came back here, or it came back here after the last change there
				L.opened >= R.m ? pushEnd(id, endOf(L)) : pull(id, R, L);
				continue;
			}
			if (R && R.end) { state.s[id] = {m: R.m, h: null}; continue }
			// came back or removed here since the last sync (no copy there any more: nothing to tell)
			if (S && S.h !== null) R ? pushEnd(id, endOf(L)) : delete state.s[id];
			continue;
		}

		// not here at all
		if (R && !R.end) {
			if (!S) { if (!R.content.incognito) pull(id, R, null); continue }
			if (S.h !== null && R.m === S.m) { pushEnd(id, {opened: now, gone: true}); continue }	// removed here
			if (R.m !== S.m) pull(id, R, null);
			continue;
		}
		delete state.s[id];
	}

	/* Tidying: ended snoozes everyone has heard about, devices long gone */
	for (var [id, R] of Object.entries(remote.entries)) {
		if (R.end && now - R.m > SYNC_END_KEPT_DAYS * 864e5 && !writes[`s:${id}`]) R.keys.forEach(k => removals.add(k));
	}
	for (var [id, d] of Object.entries(remote.devices)) {
		if (id !== me && now - (d.a || 0) > SYNC_DEVICE_KEPT_DAYS * 864e5) removals.add(`d:${id}`);
	}
	writes[`d:${me}`] = Object.assign({}, remote.devices[me], {n: config.name, a: Math.max((remote.devices[me] || {}).a || 0, state.beat || 0)});
	if (canonicalJson(writes[`d:${me}`]) === canonicalJson(remote.devices[me])) delete writes[`d:${me}`];
	// an ended snooze has one item: drop the other parts of what it was
	for (var key of Object.keys(writes)) {
		if (!key.startsWith('s:')) continue;
		var R = remote.entries[key.slice(2)];
		if (R) R.keys.filter(k => k !== key).forEach(k => removals.add(k));
	}

	/* What fits: settings, devices and endings always; then the snoozes coming back soonest, while there's room */
	var used = new Map(Object.entries(all).map(([k, v]) => [k, itemBytes(k, v)]));
	var apply = (items, removed) => {
		removed.forEach(k => used.delete(k));
		Object.entries(items).forEach(([k, v]) => used.set(k, itemBytes(k, v)));
	};
	var total = _ => [...used.values()].reduce((a, b) => a + b, 0);
	apply(writes, removals);
	var unsynced = [], fitting = [];
	pushes.sort((a, b) => a.wakeUpTime - b.wakeUpTime);
	for (var p of pushes) {
		var R = remote.entries[p.id], stale = R ? R.keys.filter(k => !(k in p.items)) : [];
		var trial = new Map(used);
		stale.forEach(k => trial.delete(k));
		Object.entries(p.items).forEach(([k, v]) => trial.set(k, itemBytes(k, v)));
		var bytes = [...trial.values()].reduce((a, b) => a + b, 0);
		if (bytes > SYNC_LIMITS.total - SYNC_HEADROOM || trial.size > SYNC_LIMITS.items - 8) { unsynced.push(p.id); continue }
		used = trial;
		fitting.push(p);
		Object.assign(writes, p.items);
		stale.forEach(k => removals.add(k));
	}
	removals.forEach(k => { if (k in writes) removals.delete(k) });

	/* Write: the sync area first, then this browser */
	try {
		if (Object.keys(writes).length) await chrome.storage.sync.set(writes);
		if (removals.size) await chrome.storage.sync.remove([...removals]);
		fitting.forEach(p => state.s[p.id] = p.state);
		state.error = null;
	} catch (e) {
		// over a limit after all, or too many writes this minute or hour: this browser keeps its data, and tries again
		state.error = String(e && e.message || e);
		chrome.alarms.create('syncRetry', {delayInMinutes: /WRITE_OPERATIONS/i.test(state.error) ? 2 : 10});
		await chrome.storage.local.set({syncState: Object.assign(await getSyncState(), {error: state.error})});
		return;
	}
	state.unsynced = unsynced;
	state.bytes = total();
	state.lastSync = now;
	await chrome.storage.local.set({syncState: state});

	if (localTabs.size) {
		// read again: a page may have saved since this run began
		var latest = await getSnoozedTabs() || [];
		for (var [id, t] of localTabs) {
			var i = latest.findIndex(x => x.id === id);
			if (t === null) { if (i > -1) latest.splice(i, 1) }
			else if (i > -1) latest[i] = t;
			else latest.push(t);
		}
		await saveTabs(latest);
	}
	if (Object.keys(localOptions).length || removedOptions.size) {
		var latestOptions = Object.assign(await getOptions() || {}, localOptions);
		removedOptions.forEach(k => delete latestOptions[k]);
		await saveOptions(latestOptions);
	}
}

/*	TURNING IT ON AND OFF (from Settings; the background does the syncing, see onSyncConfigChanged) 	*/
// On: this browser's snoozes join the ones already synced (nothing is replaced), and it takes the synced settings
var turnSyncOn = _ => setSyncConfig({on: true});
// Off: everything stays in this browser. With remove, the synced copy goes too. Other browsers with sync still on
// keep their snoozes, and put them back.
async function turnSyncOff(remove = false) {
	await setSyncConfig({on: false});
	if (remove && chrome.storage.sync) await chrome.storage.sync.clear();
}
// In the background: starting afresh each time sync is turned on, so it's a merge, not a comparison with old state
async function onSyncConfigChanged(change) {
	var was = change.oldValue || {}, now = change.newValue || {};
	if (!!was.on !== !!now.on) {
		syncQueue = syncQueue.catch(_ => {}).then(async _ => {
			await chrome.storage.local.set({syncState: {s: {}, o: {}, unsynced: []}});
			if (now.on) await beat(true);
		});
		await syncQueue;
	}
	if (now.on && (!was.on || was.name !== now.name)) await runSync();
}

/*	WHO BRINGS A TAB BACK 	*/
// Each device notes when it was last in use (the computer active, not idle or locked). Not more often than
// every few minutes, so the sync area isn't written all day. In the sync queue, as it changes syncState too.
function syncHeartbeat(force = false) {
	return syncQueue = syncQueue.catch(_ => {}).then(_ => beat(force)).catch(e => console.error('Sync failed', e));
}
async function beat(force) {
	if (!syncAvailable()) return;
	var config = await getSyncConfig();
	if (!config.on) return;
	if (!force && await idleState() !== 'active') return;
	var state = await getSyncState(), now = Date.now();
	if (!force && now - (state.beat || 0) < SYNC_HEARTBEAT_MINUTES * 60000) return;
	state.beat = now;
	await chrome.storage.local.set({syncState: state});
	try { await chrome.storage.sync.set({[`d:${config.device}`]: {n: config.name, a: now}}) } catch (e) {}
}
async function idleState() {
	try { return await chrome.idle.queryState(120) } catch (e) { return 'active' }
}
// What the background needs to decide, read once for every snooze due at the same moment
async function getWakeContext() {
	if (!syncAvailable()) return {on: false};
	var config = await getSyncConfig();
	if (!config.on) return {on: false};
	return {on: true, me: config.device, mode: await getOptions('syncWake') || DEFAULT_OPTIONS.syncWake, devices: await getSyncDevices(), idle: await idleState()};
}
// "The device I'm using": the device used most recently brings a due tab back. All the devices see the same
// records, so they agree without talking to each other. If nobody's at a computer, it waits for the first one
// to be used. If the chosen device doesn't bring it back within a few minutes (closed just then), any device in
// use takes over. Startup snoozes come back in the browser that starts.
function bringsBackHere(t, ctx, now = Date.now()) {
	if (!ctx || !ctx.on || ctx.mode === 'all' || isStartupEntry(t)) return true;
	var others = Object.entries(ctx.devices || {}).filter(([id]) => id !== ctx.me).map(([, d]) => d);
	// the only device that has used sync lately: as without sync
	if (!others.some(d => now - (d.a || 0) < SYNC_DEVICE_KEPT_DAYS * 864e5)) return true;
	if (ctx.idle !== 'active') return false;
	var mine = ((ctx.devices || {})[ctx.me] || {}).a || 0;
	var inUse = others.filter(d => now - (d.a || 0) < SYNC_IN_USE_MINUTES * 60000);
	if (inUse.every(d => mine >= d.a)) return true;
	return now - (t.wakeUpTime || 0) > SYNC_TAKEOVER_MINUTES * 60000;
}
