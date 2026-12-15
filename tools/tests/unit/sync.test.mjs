// Sync (sync.js): the sync area's format, splitting big snoozes, and syncNow() between two devices that share one
// sync area, as two browsers signed in to the same account would. The end-to-end tests cover the same in Chrome.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle, SyncArea} from './harness.mjs';

const NOW = '2026-12-16T10:00:00';
const DAY = 864e5;

// Two devices on one account, with sync on and named A and B
async function twoDevices({options = {}} = {}) {
	const sync = new SyncArea();
	const make = async name => {
		const ext = load({now: NOW, sync, local: {snoozed: [], snoozedOptions: {weekStart: 0, syncWake: 'active', backup: 'off', ...options}, syncConfig: {on: true, device: `device${name}`, name}}});
		await settle();
		return ext;
	};
	const A = await make('A'), B = await make('B');
	return {sync, A, B};
}
const snooze = (ext, id, fields = {}) => ({id, title: id, url: `https://example.com/${id}`, wakeUpTime: ext.Date.now() + DAY, timeCreated: ext.Date.now(), ...fields});
const add = async (ext, ...tabs) => ext.saveTabs((await ext.getSnoozedTabs()).concat(tabs));
const tab = async (ext, id) => (await ext.getSnoozedTabs()).find(t => t.id === id);
// later, on every device's clock
const tick = (ms, ...exts) => exts.forEach(e => e.setNow(e.Date.now() + ms));

test('canonicalJson and syncHash don\'t depend on key order', async () => {
	const ext = load();
	assert.equal(ext.canonicalJson({b: 1, a: [1, {d: 2, c: undefined}]}), '{"a":[1,{"d":2}],"b":1}');
	assert.equal(ext.syncHash({a: 1, b: 2}), ext.syncHash({b: 2, a: 1}));
	assert.notEqual(ext.syncHash({a: 1}), ext.syncHash({a: 2}));
});

test('syncedContent and fromSynced: window ids and startup times stay on each device', async () => {
	const ext = load({now: NOW});
	const t = {id: 'x', url: 'u', windowId: 7, browserSession: 's', opened: 1, deleted: true, wakeUpTime: 5};
	assert.deepEqual(Object.keys(ext.syncedContent(t)).sort(), ['id', 'url', 'wakeUpTime']);
	const startup = ext.syncedContent({id: 's', startUp: true, wakeUpTime: 5});
	assert.equal(startup.wakeUpTime, undefined);
	const back = ext.fromSynced({id: 'x', title: 'new'}, {id: 'x', windowId: 3, browserSession: 'here'});
	assert.equal(back.windowId, 3);
	assert.equal(back.browserSession, 'here');
	const ended = ext.fromSynced({id: 'x'}, {id: 'x', windowId: 3, opened: 1});
	assert.equal(ended.windowId, undefined, 'history\'s window doesn\'t carry over');
	const s = ext.fromSynced({id: 's', startUp: true}, null);
	assert.ok(ext.dayjs(s.wakeUpTime).year() >= 2046, 'a startup snooze from elsewhere waits for this browser to start');
	assert.equal(ext.fromSynced({id: 's', startUp: true}, {id: 's', startUp: true, wakeUpTime: 42}).wakeUpTime, 42);
	assert.ok(ext.isSyncable({id: 'a'}) && !ext.isSyncable({id: 'a', opened: 1}) && !ext.isSyncable({id: 'a', incognito: true}) && !ext.isSyncable({}));
});

test('splitIntoItems and readSyncArea: a big snooze round-trips, each item under the limit', async () => {
	const ext = load({now: NOW});
	const content = {id: 'big', tabs: Array.from({length: 120}, (_, i) => ({title: `Page ${i} 😴 ${'é'.repeat(i % 7)}`, url: `https://example.com/${i}?q=${'x'.repeat(50)}`}))};
	const json = JSON.stringify(content);
	const items = ext.splitIntoItems('big', json, 123, 'dev');
	const keys = Object.keys(items);
	assert.ok(keys.length > 1);
	assert.equal(items['s:big'].n, keys.length);
	for (const [k, v] of Object.entries(items)) assert.ok(ext.itemBytes(k, v) <= ext.SYNC_LIMITS.item, `${k} fits`);
	const read = ext.readSyncArea(items).entries.big;
	assert.equal(read.broken, undefined);
	assert.equal(JSON.stringify(read.content), json);
	assert.deepEqual([...read.keys].sort(), keys.sort());
});

test('splitIntoItems never cuts an emoji in half', async () => {
	const ext = load({now: NOW});
	ext.SYNC_LIMITS.item = 300;
	// shifted by 0 to 40 letters, so the cuts land on every position inside an emoji
	for (let shift = 0; shift <= 40; shift++) {
		const json = JSON.stringify({t: 'a'.repeat(shift) + '😴x'.repeat(300)});
		const items = ext.splitIntoItems('e', json, 1, 'd');
		for (const v of Object.values(items)) {
			const last = v.p.charCodeAt(v.p.length - 1);
			assert.ok(!(last >= 0xD800 && last <= 0xDBFF), `shift ${shift}: no part ends with half an emoji`);
		}
		assert.equal(JSON.stringify(ext.readSyncArea(items).entries.e.content), json);
	}
});

test('readSyncArea: missing or mismatched parts mark a snooze broken; settings, devices and endings', async () => {
	const ext = load({now: NOW});
	ext.SYNC_LIMITS.item = 300;
	const items = ext.splitIntoItems('w', JSON.stringify({x: 'y'.repeat(1000)}), 5, 'd');
	const missing = {...items}; delete missing['s:w:2'];
	assert.equal(ext.readSyncArea(missing).entries.w.broken, true);
	const stale = {...items, 's:w:2': {...items['s:w:2'], m: 4}};
	assert.equal(ext.readSyncArea(stale).entries.w.broken, true);
	const area = ext.readSyncArea({'o:theme': {m: 1, d: 'a', v: 'dark'}, 'd:a': {n: 'Laptop', a: 1}, 's:gone': {m: 2, d: 'a', end: {opened: 2, gone: true}}, 'junk': 3, 's:orphan:2': {m: 1, p: 'x'}});
	assert.equal(area.options.theme.v, 'dark');
	assert.equal(area.devices.a.n, 'Laptop');
	assert.equal(area.entries.gone.end.gone, true);
	assert.equal(area.entries.gone.content, undefined);
});

test('syncNow: a snooze made on one device arrives on the other, marked with where it came from', async () => {
	const {sync, A, B} = await twoDevices();
	await add(A, snooze(A, 'one', {windowId: 9, browserSession: 'sessA'}));
	await A.syncNow();
	assert.ok(sync.data['s:one']);
	assert.equal(JSON.parse(sync.data['s:one'].p).windowId, undefined, 'window ids stay on A');
	assert.equal(sync.data['d:deviceA'].n, 'A');
	assert.equal((await tab(A, 'one')).device, 'deviceA');
	await B.syncNow();
	const there = await tab(B, 'one');
	assert.equal(there.title, 'one');
	assert.equal(there.device, 'deviceA');
	assert.equal(there.windowId, undefined);
});

test('syncNow: history and private snoozes stay on their device', async () => {
	const {sync, A, B} = await twoDevices();
	await add(A, snooze(A, 'private', {incognito: true}), snooze(A, 'old', {opened: A.Date.now() - 1000}));
	await A.syncNow();
	assert.equal(sync.data['s:private'], undefined);
	assert.equal(sync.data['s:old'], undefined);
	await B.syncNow();
	assert.equal((await B.getSnoozedTabs()).length, 0);
});

test('syncNow: an edit on either side reaches the other, keeping each device\'s window', async () => {
	const {A, B} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow(); await B.syncNow();
	const onB = await tab(B, 'x');
	await B.saveTab({...onB, windowId: 4, browserSession: 'sessB'});
	await B.syncNow();
	tick(1000, A, B);
	const onA = await tab(A, 'x');
	await A.saveTab({...onA, title: 'Renamed on A', modifiedTime: A.Date.now()});
	await A.syncNow(); await B.syncNow();
	const after = await tab(B, 'x');
	assert.equal(after.title, 'Renamed on A');
	assert.equal(after.windowId, 4, 'B keeps its own window');
	tick(1000, A, B);
	await B.saveTab({...after, title: 'Renamed on B'});
	await B.syncNow(); await A.syncNow();
	assert.equal((await tab(A, 'x')).title, 'Renamed on B');
});

test('syncNow: a change to only a local field isn\'t written to the sync area', async () => {
	const {sync, A} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow();
	const before = sync.data['s:x'].m;
	tick(1000, A);
	await A.saveTab({...await tab(A, 'x'), windowId: 99, browserSession: 'other'});
	await A.syncNow();
	assert.equal(sync.data['s:x'].m, before);
});

test('syncNow: when both changed, this device\'s change wins', async () => {
	const {A, B} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow(); await B.syncNow();
	tick(1000, A, B);
	await A.saveTab({...await tab(A, 'x'), title: 'from A'});
	await B.saveTab({...await tab(B, 'x'), title: 'from B'});
	await A.syncNow();
	tick(5, B);				// a moment later
	await B.syncNow();		// B changed too, since it last synced: B's change goes up
	await A.syncNow();
	assert.equal((await tab(A, 'x')).title, 'from B');
	assert.equal((await tab(B, 'x')).title, 'from B');
});

test('syncNow: coming back on one device ends the snooze on the other ("The device I\'m using")', async () => {
	const {sync, A, B} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow(); await B.syncNow();
	tick(DAY + 1000, A, B);
	await A.saveTab({...await tab(A, 'x'), opened: A.Date.now()});
	await A.syncNow();
	assert.ok(sync.data['s:x'].end);
	assert.equal(sync.data['s:x'].end.early, undefined);
	await B.syncNow();
	assert.ok((await tab(B, 'x')).opened, 'it is history on B too');
});

test('syncNow: "All my devices": back by itself elsewhere still comes back here; opened early, it ends here too', async () => {
	const {A, B} = await twoDevices({options: {syncWake: 'all'}});
	await add(A, snooze(A, 'onTime'), snooze(A, 'early'));
	await A.syncNow(); await B.syncNow();
	await A.saveTab({...await tab(A, 'early'), opened: A.Date.now() + 1});	// opened by hand before its time
	tick(DAY + 1000, A, B);
	await A.saveTab({...await tab(A, 'onTime'), opened: A.Date.now()});
	await A.syncNow(); await B.syncNow();
	assert.equal((await tab(B, 'onTime')).opened, undefined);
	assert.ok((await tab(B, 'early')).opened);
});

test('syncNow: removing a snooze ends it everywhere; deleting it outright removes it everywhere', async () => {
	const {sync, A, B} = await twoDevices();
	await add(A, snooze(A, 'removed'), snooze(A, 'deleted'));
	await A.syncNow(); await B.syncNow();
	tick(1000, A, B);
	await A.saveTabs((await A.getSnoozedTabs()).filter(t => t.id !== 'deleted').map(t => t.id === 'removed' ? {...t, opened: A.Date.now(), deleted: true} : t));
	await A.syncNow();
	assert.equal(sync.data['s:removed'].end.deleted, true);
	assert.equal(sync.data['s:deleted'].end.gone, true);
	await B.syncNow();
	assert.equal((await tab(B, 'removed')).deleted, true);
	assert.equal(await tab(B, 'deleted'), undefined);
});

test('syncNow: snoozed again after it ended elsewhere, it syncs again', async () => {
	const {sync, A, B} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow(); await B.syncNow();
	tick(1000, A, B);
	await A.saveTab({...await tab(A, 'x'), opened: A.Date.now()});
	await A.syncNow(); await B.syncNow();
	tick(1000, A, B);
	await B.saveTab({...await tab(B, 'x'), opened: undefined, wakeUpTime: B.Date.now() + 2 * DAY, modifiedTime: B.Date.now()});
	await B.syncNow();
	assert.equal(sync.data['s:x'].end, undefined);
	await A.syncNow();
	assert.equal((await tab(A, 'x')).opened, undefined, 'it is waiting on A again');
});

test('syncNow: settings sync both ways; automatic backups don\'t', async () => {
	const {sync, A, B} = await twoDevices();
	await A.syncNow(); await B.syncNow();
	assert.ok(sync.data['o:weekStart']);
	assert.equal(sync.data['o:backup'], undefined);
	tick(1000, A, B);
	await A.saveOptions({...await A.getOptions(), weekStart: 3, backup: 'daily'});
	await A.syncNow(); await B.syncNow();
	assert.equal(await B.getOptions('weekStart'), 3);
	assert.equal(await B.getOptions('backup'), 'off');
	tick(1000, A, B);
	const o = await B.getOptions(); delete o.weekStart; await B.saveOptions(o);
	await B.syncNow(); await A.syncNow();
	assert.equal(await A.getOptions('weekStart'), undefined, 'a setting removed on one device is removed on the other');
});

test('syncNow: a device joining takes the settings already synced', async () => {
	const {A, B} = await twoDevices();
	await A.saveOptions({...await A.getOptions(), weekStart: 5});
	await A.syncNow();
	await B.saveOptions({...await B.getOptions(), weekStart: 2});	// set before B ever synced
	await B.syncNow();
	assert.equal(await B.getOptions('weekStart'), 5);
});

test('syncNow: a snooze that doesn\'t fit stays here, marked unsynced, and syncs once there\'s room', async () => {
	const {sync, A} = await twoDevices();
	await A.syncNow();
	A.SYNC_LIMITS.total = (await A.getSyncState()).bytes + A.SYNC_HEADROOM + 600;
	await add(A, snooze(A, 'soon', {wakeUpTime: A.Date.now() + 1000, title: 's'}), snooze(A, 'big', {title: 'x'.repeat(2000)}));
	await A.syncNow();
	const state = await A.getSyncState();
	assert.deepEqual([...state.unsynced], ['big']);
	assert.ok(sync.data['s:soon'], 'the one coming back soonest gets the room');
	assert.equal(sync.data['s:big'], undefined);
	A.SYNC_LIMITS.total = 102400;
	await A.syncNow();
	assert.deepEqual([...(await A.getSyncState()).unsynced], []);
	assert.ok(sync.data['s:big']);
});

test('syncNow: a failed write keeps this browser\'s data and retries later', async () => {
	const {sync, A} = await twoDevices();
	await add(A, snooze(A, 'x'));
	sync.failNext = 'MAX_WRITE_OPERATIONS_PER_MINUTE quota exceeded';
	await A.syncNow();
	assert.match((await A.getSyncState()).error, /WRITE_OPERATIONS/);
	assert.ok(A.calls.some(c => c.api === 'alarms.create' && c.args[0] === 'syncRetry' && c.args[1].delayInMinutes === 2));
	assert.ok(await tab(A, 'x'));
	await A.syncNow();
	assert.equal((await A.getSyncState()).error, null);
	assert.ok(sync.data['s:x']);
});

test('syncNow: endings and devices long gone are tidied away', async () => {
	const {sync, A} = await twoDevices();
	const old = A.Date.now() - 61 * DAY;
	await sync.set({'s:ancient': {m: old, d: 'deviceZ', end: {opened: old}}, 'd:deviceZ': {n: 'Old phone', a: old}, 'd:deviceY': {n: 'Desktop', a: A.Date.now()}});
	await A.syncNow();
	assert.equal(sync.data['s:ancient'], undefined);
	assert.equal(sync.data['d:deviceZ'], undefined);
	assert.ok(sync.data['d:deviceY']);
});

test('syncNow does nothing with sync off', async () => {
	const sync = new SyncArea();
	const ext = load({now: NOW, sync, local: {snoozed: [{id: 'x', title: 'x', url: 'https://a.com', wakeUpTime: 1e15, timeCreated: 1}], syncConfig: {on: false, device: 'd', name: 'n'}}});
	await settle();
	await ext.syncNow();
	assert.deepEqual(Object.keys(sync.data), []);
});

test('turnSyncOff(true) empties the sync area and keeps the snoozes', async () => {
	const {sync, A} = await twoDevices();
	await add(A, snooze(A, 'x'));
	await A.syncNow();
	await A.turnSyncOff(true);
	assert.deepEqual(Object.keys(sync.data), []);
	assert.ok(await tab(A, 'x'));
	assert.equal((await A.getSyncConfig()).on, false);
});

test('getSyncConfig: a new device gets an id and a name', async () => {
	const ext = load();
	await settle();
	const c = await ext.getSyncConfig();
	assert.match(c.device, /^[a-zA-Z0-9]{16}$/);
	assert.equal(c.name, 'Chrome on Windows');
	assert.equal(c.on, false);
	assert.equal((await ext.getSyncConfig()).device, c.device, 'and keeps them');
});

test('bringsBackHere: which device brings a due tab back', async () => {
	const ext = load({now: NOW});
	const now = ext.Date.now(), due = {id: 'w', wakeUpTime: now - 60e3};
	const ctx = (here, there, extra = {}) => ({on: true, me: 'A', mode: 'active', idle: 'active', devices: {A: {a: here}, B: {a: there}}, ...extra});
	assert.ok(ext.bringsBackHere(due, {on: false}, now), 'sync off');
	assert.ok(ext.bringsBackHere(due, {on: true, me: 'A', mode: 'active', idle: 'idle', devices: {A: {a: now}}}, now), 'the only device');
	assert.ok(ext.bringsBackHere(due, ctx(now - 1000, now - 5000), now), 'used most recently');
	assert.ok(!ext.bringsBackHere(due, ctx(now - 5000, now - 1000), now), 'the other was used more recently');
	assert.ok(!ext.bringsBackHere(due, ctx(now - 1000, now - DAY, {idle: 'idle'}), now), 'nobody is using this one');
	assert.ok(ext.bringsBackHere(due, ctx(now - 30 * 60e3, now - 20 * 60e3), now), 'the others haven\'t been used lately');
	assert.ok(ext.bringsBackHere({id: 'w', wakeUpTime: now - 4 * 60e3}, ctx(now - 5000, now - 1000), now), 'takes over after a few minutes');
	assert.ok(ext.bringsBackHere(due, ctx(now - 5000, now - 1000, {mode: 'all'}), now), '"All my devices"');
	assert.ok(ext.bringsBackHere({id: 'w', startUp: true, wakeUpTime: now - 1}, ctx(now - 5000, now - 1000), now), 'startup snoozes');
	assert.ok(ext.bringsBackHere(due, ctx(now, now - 61 * DAY), now), 'a device gone for 60 days doesn\'t count');
});
