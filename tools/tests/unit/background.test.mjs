// The background (background.js): bringing due tabs back, the next alarm, the address bar's search
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle} from './harness.mjs';

const NOW = '2026-12-16T10:00:00';
const SCRIPTS = ['common.js', 'sync.js', 'background.js'];
const bg = async snoozed => { const ext = load({now: NOW, scripts: SCRIPTS, local: {snoozed, snoozedOptions: {morning: [9, 0], evening: [18, 0], comeBack: 'current'}}}); await settle(); return ext };
const entry = (id, wakeIn, fields = {}) => ({id, title: id, url: `https://example.com/${id}`, wakeUpTime: Date.parse(NOW) + wakeIn, timeCreated: 1, ...fields});
const opened = ext => ext.calls.filter(c => c.api === 'tabs.create' || c.api === 'windows.create').map(c => JSON.stringify(c.args[0]));

test('wakeMeUp: due tabs come back and become history; others wait', async () => {
	const tabs = [entry('due', -1000), entry('later', 3600e3), entry('paused', -1000, {paused: true}), entry('done', -5000, {opened: Date.parse(NOW) - 4000})];
	const ext = await bg(tabs);
	await ext.wakeMeUp(await ext.getSnoozedTabs());
	const after = Object.fromEntries((await ext.getSnoozedTabs()).map(t => [t.id, t]));
	assert.equal(after.due.opened, ext.Date.now());
	assert.equal(after.later.opened, undefined);
	assert.equal(after.paused.opened, undefined);
	assert.equal(after.done.opened, Date.parse(NOW) - 4000, 'history is left alone');
	const o = opened(ext);
	assert.equal(o.length, 1);
	assert.match(o[0], /example\.com\/due/);
});

test('wakeMeUp: a repeating snooze comes back and is rescheduled, not ended', async () => {
	const ext = await bg([entry('daily', -1000, {repeat: {type: 'daily', time: [9, 59]}})]);
	await ext.wakeMeUp(await ext.getSnoozedTabs());
	const t = await ext.getSnoozedTabs('daily');
	assert.equal(t.opened, undefined);
	assert.equal(ext.dayjs(t.wakeUpTime).format('ddd D HH:mm'), 'Thu 17 09:59');
	assert.equal(opened(ext).length, 1);
});

test('wakeMeUp: nothing due, nothing opens or changes', async () => {
	const ext = await bg([entry('later', 1000)]);
	await ext.wakeMeUp(await ext.getSnoozedTabs());
	assert.equal(opened(ext).length, 0);
	assert.equal((await ext.getSnoozedTabs('later')).opened, undefined);
});

test('wakeMeUp: with sync on, a tab waits for the device in use', async () => {
	const ext = await bg([entry('due', -1000)]);
	const now = ext.Date.now();
	await ext.chrome.storage.local.set({syncConfig: {on: true, device: 'me', name: 'Here'}});
	await ext.chrome.storage.sync.set({'d:me': {n: 'Here', a: now - 60e3}, 'd:other': {n: 'There', a: now - 1000}});
	await ext.wakeMeUp(await ext.getSnoozedTabs());
	assert.equal((await ext.getSnoozedTabs('due')).opened, undefined, 'the other device was used more recently');
	assert.equal(opened(ext).length, 0);
});

test('setNextAlarm: at the next wake-up time, or in an hour at the latest', async () => {
	const alarm = ext => ext.calls.filter(c => c.api === 'alarms.create').at(-1).args[1].when - ext.Date.now();
	let ext = await bg([]);
	await ext.setNextAlarm([entry('a', 600e3), entry('b', 300e3), entry('p', 60e3, {paused: true}), entry('o', 10e3, {opened: 1})]);
	assert.equal(alarm(ext), 300e3, 'paused and history don\'t count');
	ext = await bg([]);
	await ext.setNextAlarm([entry('a', 5 * 3600e3)]);
	assert.equal(alarm(ext), 3600e3);
	ext = await bg([]);
	await ext.setNextAlarm([entry('a', -1000)]);
	assert.equal(alarm(ext), 60e3, 'a due tab: look again in a minute');
});

test('the address bar: matches, soonest first, history after', async () => {
	const ext = await bg([
		entry('report-later', 2 * 864e5, {title: 'Report B'}),
		entry('report-soon', 3600e3, {title: 'Report A'}),
		entry('report-old', -864e5, {title: 'Report C', opened: Date.parse(NOW) - 1000}),
		{id: 'w', title: '2 tabs', wakeUpTime: Date.parse(NOW) + 864e5, timeCreated: 1, tabs: [{title: 'Report D', url: 'https://d.com'}, {title: 'Other', url: 'https://e.com'}]},
		entry('unrelated', 1000),
	]);
	const m = await ext.getOmniboxMatches('report');
	assert.deepEqual([...m.map(x => x.page.url)], ['https://example.com/report-soon', 'https://d.com', 'https://example.com/report-later', 'https://example.com/report-old']);
	assert.match(m[1].label, /in 2 tabs$/);
	assert.match(m[3].label, /^came back/);
	assert.equal((await ext.getOmniboxMatches('   ')).length, 0);
});

test('the address bar: markup is escaped and matches highlighted', async () => {
	const ext = await bg([]);
	assert.equal(ext.omniboxText('Tom & Jerry <3', ['jerry']), 'Tom &amp; <match>Jerry</match> &lt;3');
	assert.equal(ext.omniboxText('a.b.c', ['.']), 'a<match>.</match>b<match>.</match>c', 'regex characters are taken literally');
	assert.equal(ext.omniboxText('x', ['on_time']), 'x', 'state words aren\'t highlighted');
	assert.equal(ext.escapeXml(`"'`), '&quot;&apos;');
});
