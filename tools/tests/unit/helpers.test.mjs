// Search, URLs, labels and the other small helpers in common.js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle} from './harness.mjs';

const ext = load({now: '2026-12-16T10:00'});
await settle();
const NOW = ext.Date.now();

test('getSearchWords: phrases become single words', () => {
	assert.deepEqual([...ext.getSearchWords('  Due Now  on time next week ')], ['due', 'on_time', 'next_week']);
	assert.deepEqual([...ext.getSearchWords('next launch github')], ['startup', 'github']);
	assert.deepEqual([...ext.getSearchWords('')], []);
});

test('searchEntry: titles, addresses, tabs in a window, and whole-word states', () => {
	const q = (t, s) => ext.searchEntry(t, ext.getSearchWords(s));
	const due = {id: 'a', title: 'Quarterly Report', url: 'https://www.github.com/x', wakeUpTime: NOW - 1000, timeCreated: NOW - 5000};
	const win = {id: 'b', title: '2 tabs', tabs: [{title: 'Docs', url: 'https://docs.example.com'}, {title: 'Mail', url: 'https://mail.example.com'}], wakeUpTime: NOW + 864e5, timeCreated: NOW};
	const repeat = {id: 'c', title: 'x', url: 'https://a.com', repeat: {type: 'daily'}, wakeUpTime: NOW + 1000, timeCreated: NOW};
	const paused = {id: 'd', title: 'x', url: 'https://a.com', paused: true, wakeUpTime: NOW - 1000, timeCreated: NOW};
	assert.ok(q(due, 'quarterly report'));
	assert.ok(q(due, 'github'));
	assert.ok(q(due, 'due'));
	assert.ok(!q(due, 'quarterly nothere'), 'every word has to match');
	assert.ok(q(win, 'mail'));
	assert.ok(q(win, 'window'));
	assert.ok(q(win, 'tomorrow'));
	assert.ok(!q(win, 'due'));
	assert.ok(q(repeat, 'recurring'));
	assert.ok(q(paused, 'paused') && !q(paused, 'due'), 'a paused tab is never due');
	assert.ok(!q(due, 'wed'), 'part of a date word only searches titles and addresses');
	assert.ok(q(due, 'wednesday'));
});

test('isValid: which addresses can be snoozed', () => {
	const v = url => ext.isValid({url});
	assert.ok(v('https://example.com'));
	assert.ok(v('http://example.com'));
	assert.ok(v('file:///C:/notes.txt'), 'Chrome can reopen local files');
	assert.ok(v('chrome://settings'));
	assert.ok(v('about:reader?url=https%3A%2F%2Fexample.com'));
	assert.ok(!v('chrome://newtab/'));
	assert.ok(!v('edge://new-tab-page'));
	assert.ok(!v('about:blank'));
	assert.ok(!v('javascript:alert(1)'));
	assert.ok(!ext.isValid({}));
});

test('isValid: Firefox can\'t reopen local files or browser pages', async () => {
	const ff = load({browser: 'firefox'});
	await settle();
	assert.equal(ff.getBrowser(), 'firefox');
	assert.ok(!ff.isValid({url: 'file:///C:/notes.txt'}));
	assert.ok(!ff.isValid({url: 'chrome://settings'}));
	assert.ok(ff.isValid({url: 'moz-extension://abc/page.html'}));
});

test('verifyTab: a snooze needs an id, a title, an address or tabs, and its times', () => {
	const ok = {id: 'a', title: 't', url: 'https://a.com', wakeUpTime: 1, timeCreated: 1};
	assert.ok(ext.verifyTab(ok));
	assert.ok(ext.verifyTab({...ok, url: undefined, tabs: [{url: 'https://a.com'}]}));
	for (const k of ['id', 'title', 'wakeUpTime', 'timeCreated', 'url']) assert.ok(!ext.verifyTab({...ok, [k]: undefined}), k);
	assert.ok(!ext.verifyTab({...ok, url: undefined, tabs: []}));
	assert.ok(!ext.verifyTab(null));
});

test('addresses: hostnames, sites, readable addresses, reader view', () => {
	assert.equal(ext.getHostname('https://www.github.com/a?b'), 'www.github.com');
	assert.equal(ext.getHostname('not a url'), undefined);
	assert.equal(ext.getSite('https://www.github.com/a'), 'github.com');
	assert.equal(ext.getSite(undefined), undefined);
	assert.equal(ext.getBetterUrl('https://example.com/path/x?utm=1#h'), 'example.com/path/x');
	assert.equal(ext.getBetterUrl('garbage'), 'garbage');
	assert.equal(ext.getOpenableUrl('about:reader?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1'), 'https://example.com/a?b=1');
	assert.equal(ext.getOpenableUrl('https://example.com'), 'https://example.com');
	assert.equal(ext.getSiteCountLabel([{url: 'https://a.com/1'}, {url: 'https://a.com/2'}]), '1 website');
	assert.equal(ext.getSiteCountLabel([{url: 'https://a.com'}, {url: 'https://b.com'}]), '2 different websites');
	assert.ok(ext.getFaviconUrl('https://a.com').startsWith('chrome-extension://testid/_favicon/?pageUrl=https%3A%2F%2Fa.com'));
	assert.equal(ext.getFaviconUrl('file:///x'), '../icons/file.svg');
});

test('labels: tab counts, groups, ordinals, evenings, spoken labels', () => {
	assert.equal(ext.getTabCountLabel([1]), '1 tab');
	assert.equal(ext.getTabCountLabel([1, 2]), '2 tabs');
	assert.equal(ext.getGroupLabel({title: '3 tabs from 2 websites', tabs: [1, 2, 3]}), '3 tabs from 2 websites');
	assert.equal(ext.getGroupLabel({title: '1 selected tab from 1 website', tabs: [1]}), '1 tab from 1 website');
	assert.equal(ext.getGroupLabel({title: 'Research', tabs: [1, 2]}), '2 tabs · \u2068Research\u2069', 'the name is isolated, so it keeps its own direction');
	assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ext.getOrdinal),
		['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
	assert.equal(ext.getEveningLabel(18), 'This Evening');
	assert.equal(ext.getEveningLabel(16), 'This Afternoon');
	assert.equal(ext.getEveningLabel(21), 'Tonight');
	assert.equal(ext.getEveningLabel(21, 'tomorrow'), 'Tomorrow Night');
	assert.equal(ext.getEveningLabel(18, 'every'), 'Every Evening');
	assert.equal(ext.sayLabel('1. Tomorrow Morning'), 'Tomorrow morning');
	assert.equal(ext.sayLabel('3. Everyday, Now'), 'Every day, now');
	assert.equal(ext.sayLabel('2. every monday'), 'Every Monday');
	assert.equal(ext.sayLabel('4. my OWN label', true), 'my OWN label');
	assert.equal(ext.capitalize('hELLO wORLD'), 'Hello World');
});

test('upgradeSettings: old single-hour morning and evening become [hour, minute]', () => {
	const s = ext.upgradeSettings({morning: 8, evening: 19, popup: {}, timeOfDay: 'x'});
	assert.deepEqual([...s.morning], [8, 0]);
	assert.deepEqual([...s.evening], [19, 0]);
	assert.equal(s.timeOfDay, undefined);
	assert.equal(ext.upgradeSettings(undefined), undefined);
});

test('calcObjectSize counts keys and values', () => {
	assert.equal(ext.calcObjectSize({a: 'xyz'}), 4);
	assert.equal(ext.calcObjectSize({a: 1, b: true, c: null}), 3 + 8 + 4);
	assert.equal(ext.calcObjectSize('😴'), 4);
});

test('getTabType and sleeping', () => {
	assert.equal(ext.getTabType({tabs: [], selection: true}), 'selection');
	assert.equal(ext.getTabType({tabs: []}), 'window');
	assert.equal(ext.getTabType({url: 'x'}), 'tab');
	assert.equal(ext.sleeping([{opened: 1}, {}, {}]).length, 2);
});

test('storage helpers: getSnoozedTabs by id, saveTab, getOptions by key', async () => {
	const e = load({local: {snoozed: [{id: 'a', title: 'A'}, {id: 'b', title: 'B'}], snoozedOptions: {morning: [9, 0], theme: 'dark'}}});
	await settle();
	assert.equal((await e.getSnoozedTabs()).length, 2);
	assert.equal((await e.getSnoozedTabs('b')).title, 'B');
	assert.equal((await e.getSnoozedTabs(['a', 'b'])).length, 2);
	assert.equal((await e.getSnoozedTabs('zzz')).length, 0);
	assert.equal(await e.getOptions('theme'), 'dark');
	assert.deepEqual(Object.keys(await e.getOptions(['theme', 'nope'])), ['theme']);
	await e.saveTab({id: 'a', title: 'A2'});
	assert.equal((await e.getSnoozedTabs('a')).title, 'A2');
	await e.saveTab({id: 'c', title: 'C'});
	assert.equal((await e.getSnoozedTabs()).length, 3);
});

test('buildExport: sleeping, history and settings can each be left out', async () => {
	const e = load({local: {snoozed: [{id: 'a'}, {id: 'b', opened: 1}], snoozedOptions: {theme: 'dark'}}});
	await settle();
	const all = await e.buildExport();
	assert.equal(all.format, 'backat9-export');
	assert.equal(all.tabs.length, 2);
	assert.equal(all.options.theme, 'dark');
	assert.equal(all.app, e.chrome.runtime.getManifest().version);
	assert.deepEqual((await e.buildExport({history: false})).tabs.map(t => t.id), ['a']);
	assert.deepEqual((await e.buildExport({sleeping: false})).tabs.map(t => t.id), ['b']);
	assert.equal((await e.buildExport({settings: false})).options, undefined);
});

test('getRandomId: 16 letters and digits', () => {
	const ids = new Set(Array.from({length: 50}, () => ext.getRandomId()));
	assert.equal(ids.size, 50);
	for (const id of ids) assert.match(id, /^[a-zA-Z0-9]{16}$/);
});
