// Snooze times: the built-in choices, custom options, repeats, week start. 14 to 20 Dec 2026 is Monday to Sunday.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle, fmt} from './harness.mjs';

const at = async (now, local) => { const ext = load({now, local}); await settle(); return ext };
const withOptions = o => ({snoozedOptions: o});

test('nextWeekday: the coming day, a week away when it is today, whatever the week start', async () => {
	const ext = await at('2026-12-16T10:00');
	for (const start of [0, 1, 6]) {
		ext.applyWeekStart(start);
		const from = d => ext.dayjs(`2026-12-${d}T10:00`);
		assert.equal(fmt(ext.nextWeekday(from(14), 6)), 'Sat 19 Dec 00:00');
		assert.equal(fmt(ext.nextWeekday(from(19), 6)), 'Sat 26 Dec 00:00');
		assert.equal(fmt(ext.nextWeekday(from(20), 6)), 'Sat 26 Dec 00:00');
		assert.equal(fmt(ext.nextWeekday(from(20), 1)), 'Mon 21 Dec 00:00');
		assert.equal(fmt(ext.nextWeekday(from(14), 1)), 'Mon 21 Dec 00:00');
	}
});

test('applyWeekStart: takes 0 to 6, anything else is Sunday', async () => {
	const ext = await at('2026-12-16T10:00');
	ext.applyWeekStart('3');
	assert.equal(ext.dayjs.Ls.en.weekStart, 3);
	for (const bad of [7, -1, 'x', undefined]) {
		ext.applyWeekStart(bad);
		assert.equal(ext.dayjs.Ls.en.weekStart, 0, String(bad));
	}
});

test('the week start setting is applied at load', async () => {
	const ext = await at('2026-12-16T10:00', withOptions({weekStart: 1}));
	await ext.WEEK_START_READY;
	assert.equal(fmt(ext.dayjs().startOf('week')), 'Mon 14 Dec 00:00');
});

test('getChoices: times for a Wednesday morning, with the default morning and evening', async () => {
	const ext = await at('2026-12-16T10:30');
	const c = await ext.getChoices();
	assert.equal(fmt(c['in-an-hour'].time), 'Wed 16 Dec 11:30');
	assert.equal(fmt(c['today-evening'].time), 'Wed 16 Dec 18:00');
	assert.equal(fmt(c['tom-morning'].time), 'Thu 17 Dec 09:00');
	assert.equal(fmt(c['tom-evening'].time), 'Thu 17 Dec 18:00');
	assert.equal(fmt(c.weekend.time), 'Sat 19 Dec 00:00');
	assert.equal(fmt(c.monday.time), 'Mon 21 Dec 00:00');
	assert.equal(fmt(c.week.time), 'Wed 23 Dec 00:00');
	assert.equal(fmt(c.month.time), 'Sat 16 Jan 00:00');
	assert.ok(c.startup.time.year() >= 2046);
	assert.equal(c['today-morning'].disabled, true, 'this morning has passed at 10:30');
	assert.equal(c['today-evening'].disabled, false);
});

test('getChoices: "this morning" is offered before the morning time', async () => {
	const ext = await at('2026-12-16T07:00');
	const c = await ext.getChoices();
	assert.equal(c['today-morning'].disabled, false);
	assert.equal(fmt(c['today-morning'].time), 'Wed 16 Dec 09:00');
	assert.equal(c['tom-morning'].repeatTimeString, 'Starts Today at');
});

test('getChoices: the morning and evening settings, including the old single-number form', async () => {
	let c = await (await at('2026-12-16T05:00', withOptions({morning: [7, 15], evening: [20, 45]}))).getChoices();
	assert.equal(fmt(c['tom-morning'].time), 'Thu 17 Dec 07:15');
	assert.equal(fmt(c['today-evening'].time), 'Wed 16 Dec 20:45');
	assert.equal(c['today-evening'].name, 'Tonight');
	c = await (await at('2026-12-16T05:00', withOptions({morning: 8, evening: 17}))).getChoices();
	assert.equal(fmt(c['tom-morning'].time), 'Thu 17 Dec 08:00');
	assert.equal(fmt(c['tom-evening'].time), 'Thu 17 Dec 17:00');
});

test('getChoices: number keys follow the user\'s order, skipping hidden options', async () => {
	const ext = await at('2026-12-16T10:00', withOptions({snoozeOptions: [{id: 'month'}, {id: 'startup', hidden: true}, {id: 'week'}]}));
	const c = await ext.getChoices();
	const keys = Object.keys(c);
	assert.deepEqual(keys.slice(0, 3), ['month', 'startup', 'week']);
	assert.equal(keys.length, 10, 'built-in options missing from the list are added');
	assert.equal(c.month.key, 0);
	assert.equal(c.month.label, '0. Next Month');
	assert.equal(c.startup.hidden, true);
	assert.equal(c.startup.key, undefined);
	assert.equal(c.week.key, 1);
	assert.equal(c.month.name, 'Next Month', 'name is the label without its number');
});

test('getChoices: at most ten options are shown, the tenth on key 9', async () => {
	const custom = [1, 2].map(i => ({id: `custom-${i}`, custom: {kind: 'delay', amount: i, unit: 'day'}}));
	const ext = await at('2026-12-16T10:00', withOptions({snoozeOptions: custom}));
	const c = Object.values(await ext.getChoices());
	assert.equal(c.length, 12);
	assert.equal(c.filter(o => !o.hidden).length, 10);
	assert.equal(c[9].key, 9);
	assert.ok(c[10].hidden && c[11].hidden);
});

test('getChoices(which) returns one option', async () => {
	const ext = await at('2026-12-16T10:00');
	assert.equal((await ext.getChoices('weekend')).name, 'Saturday');
	assert.equal(await ext.getChoices('nope'), undefined);
});

test('custom options: validation', async () => {
	const ext = await at('2026-12-16T10:00');
	const ok = o => ext.isValidCustomOption(o);
	assert.ok(ok({id: 'custom-1', custom: {kind: 'delay', amount: 3, unit: 'hour'}}));
	assert.ok(ok({id: 'custom-1', custom: {kind: 'day', weekday: 5, time: 'evening'}}));
	assert.ok(ok({id: 'custom-1', custom: {kind: 'day', weekday: 0, time: [14, 30]}}));
	assert.ok(!ok({id: 'other-1', custom: {kind: 'delay', amount: 3, unit: 'hour'}}), 'id must start with custom-');
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'delay', amount: 0, unit: 'hour'}}));
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'delay', amount: 1.5, unit: 'hour'}}));
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'delay', amount: 1000, unit: 'hour'}}));
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'delay', amount: 2, unit: 'year'}}));
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'day', weekday: 7, time: 'morning'}}));
	assert.ok(!ok({id: 'custom-1', custom: {kind: 'day', weekday: 1, time: 'noon'}}));
	assert.ok(!ok({id: 'custom-1'}));
	const list = ext.getSnoozeOptionList([{id: 'custom-x', custom: {kind: 'nope'}}, null, {id: 'week'}, {id: 'not-an-option'}]);
	assert.deepEqual(list.map(o => o.id), ['week', ...ext.run('BUILT_IN_CHOICES').filter(id => id !== 'week')]);
	assert.equal(ext.getSnoozeOptionList(undefined).length, 10);
});

test('custom options: a delay, and a day at a time', async () => {
	const ext = await at('2026-12-16T10:00', withOptions({snoozeOptions: [
		{id: 'custom-1', custom: {kind: 'delay', amount: 3, unit: 'hour'}},
		{id: 'custom-2', custom: {kind: 'day', weekday: 5, time: [14, 0]}},
		{id: 'custom-3', label: 'Standup', custom: {kind: 'day', weekday: 3, time: 'morning'}},
		{id: 'custom-4', custom: {kind: 'day', weekday: 3, time: [11, 0]}},
		{id: 'custom-5', custom: {kind: 'delay', amount: 1, unit: 'day'}},
	]}));
	const c = await ext.getChoices();
	assert.equal(c['custom-1'].name, 'In 3 hours');
	assert.equal(fmt(c['custom-1'].time), 'Wed 16 Dec 13:00');
	assert.equal(c['custom-1'].timeString, 'Today');
	assert.equal(ext.menuLabel(c['custom-1']), 'In 3 hours');
	assert.equal(ext.menuLabel(c['custom-1'], true), 'in 3 hours');
	assert.equal(ext.menuLabel(c.monday, true), 'next Monday');
	assert.equal(ext.menuLabel(c.weekend, true), 'Saturday');
	assert.equal(ext.menuLabel(c.startup), 'On next startup');
	assert.equal(c['custom-2'].name, 'Friday afternoon');
	assert.equal(fmt(c['custom-2'].time), 'Fri 18 Dec 14:00');
	assert.equal(c['custom-3'].name, 'Standup', 'the user\'s own label');
	assert.equal(fmt(c['custom-3'].time), 'Wed 23 Dec 09:00', 'Wednesday 9:00 has passed today, so next week');
	assert.equal(fmt(c['custom-4'].time), 'Wed 16 Dec 11:00', 'Wednesday 11:00 is still ahead today');
	assert.equal(c['custom-5'].name, 'In 1 day');
	assert.equal(c['custom-5'].timeString, 'Tomorrow');
});

test('calculateNextSnoozeTime: hourly and daily', async () => {
	const ext = await at('2026-12-16T10:30', withOptions({morning: [9, 0], evening: [18, 0]}));
	const next = async data => fmt(ext.dayjs(await ext.calculateNextSnoozeTime(data)));
	assert.equal(await next({type: 'hourly', time: [0, 45]}), 'Wed 16 Dec 10:45');
	assert.equal(await next({type: 'hourly', time: [0, 30]}), 'Wed 16 Dec 11:30', 'the same minute is the next hour');
	assert.equal(await next({type: 'hourly', time: [0, 15]}), 'Wed 16 Dec 11:15');
	assert.equal(await next({type: 'daily', time: [10, 31]}), 'Wed 16 Dec 10:31');
	assert.equal(await next({type: 'daily', time: [10, 30]}), 'Thu 17 Dec 10:30');
	assert.equal(await next({type: 'daily', time: [8, 0]}), 'Thu 17 Dec 08:00');
	assert.equal(await next({type: 'daily_morning', time: [0, 0]}), 'Thu 17 Dec 09:00');
	assert.equal(await next({type: 'daily_evening', time: [0, 0]}), 'Wed 16 Dec 18:00');
	assert.ok(ext.dayjs(await ext.calculateNextSnoozeTime({type: 'startup', time: [0, 0]})).year() >= 2046);
	assert.equal(await ext.calculateNextSnoozeTime({type: 'unknown', time: [0, 0]}), false);
});

test('calculateNextSnoozeTime: weekly, from today, whatever the week start', async () => {
	const ext = await at('2026-12-16T10:30');
	for (const start of [0, 1, 6]) {
		ext.applyWeekStart(start);
		const next = async (weekly, time = [9, 0]) => fmt(ext.dayjs(await ext.calculateNextSnoozeTime({type: 'weekly', time, weekly})));
		assert.equal(await next([3]), 'Wed 23 Dec 09:00', `week start ${start}: Wednesday 9:00 has passed`);
		assert.equal(await next([3], [11, 0]), 'Wed 16 Dec 11:00');
		assert.equal(await next([1]), 'Mon 21 Dec 09:00');
		assert.equal(await next([0, 6]), 'Sat 19 Dec 09:00');
		assert.equal(await next([4, 2]), 'Thu 17 Dec 09:00');
	}
});

test('calculateNextSnoozeTime: monthly, with dates some months don\'t have', async () => {
	const ext = await at('2027-01-31T10:00');
	const next = async (monthly, time = [9, 0]) => fmt(ext.dayjs(await ext.calculateNextSnoozeTime({type: 'monthly', time, monthly})));
	assert.equal(await next([31]), 'Sun 28 Feb 09:00', 'the 31st in February is its last day');
	assert.equal(await next([31], [12, 0]), 'Sun 31 Jan 12:00');
	assert.equal(await next([1, 15]), 'Mon 1 Feb 09:00');
	ext.setNow('2026-12-16T10:00');
	assert.equal(await next([16, 20]), 'Sun 20 Dec 09:00');
	assert.equal(await next([1]), 'Fri 1 Jan 09:00', 'across New Year');
});

test('getTimeWithModifier: the popup\'s morning/evening modifier for a choice', async () => {
	const ext = await at('2026-12-16T10:00', withOptions({morning: [8, 30], evening: [19, 0], popup: {weekend: 'evening', monday: 'morning'}}));
	assert.equal(fmt(await ext.getTimeWithModifier('weekend')), 'Sat 19 Dec 19:00');
	assert.equal(fmt(await ext.getTimeWithModifier('monday')), 'Mon 21 Dec 08:30');
	assert.equal(fmt(await ext.getTimeWithModifier('week')), 'Wed 23 Dec 10:00', 'no modifier: the current time');
});

test('getTimeGroup: the nap room groups, across a week start and New Year', async () => {
	const ext = await at('2026-12-31T10:00');
	ext.applyWeekStart(1);
	const g = (t, ...a) => ext.getTimeGroup(t, ...a);
	const w = s => ({wakeUpTime: ext.dayjs(s).valueOf()});
	assert.equal(g(w('2026-12-31T20:00')), 'today');
	assert.equal(g(w('2027-01-01T09:00')), 'tomorrow');
	assert.equal(g(w('2027-01-03T09:00')), 'this_week', 'Sunday is still this week when weeks start on Monday');
	assert.equal(g(w('2027-01-04T09:00')), 'next_week');
	assert.equal(g(w('2027-02-01T09:00')), 'later');
	assert.equal(g(w('2026-12-30T09:00')), 'today', 'overdue counts as today');
	assert.equal(g({opened: 1, wakeUpTime: 2}), 'history');
	assert.equal(g({repeat: {}, wakeUpTime: 2}), 'recurring');
	assert.equal(g({startUp: true, wakeUpTime: 2}), 'next_startup');
	const words = [...g(w('2027-01-01T09:00'), 'wakeUpTime', true)];
	assert.deepEqual(words, ['tomorrow', 'this_week']);
	ext.applyWeekStart(0);
	assert.equal(g(w('2027-01-03T09:00')), 'next_week', 'with weeks starting on Sunday, it is next week');
});

test('formatSnoozedUntil', async () => {
	const ext = await at('2026-12-16T10:00');
	ext.applyWeekStart(0);
	const f = s => ext.formatSnoozedUntil({wakeUpTime: ext.dayjs(s).valueOf()});
	assert.equal(f('2026-12-16T15:00'), 'Today @ 3 PM');
	assert.equal(f('2026-12-16T19:30'), 'Tonight @ 7:30 PM');
	assert.equal(f('2026-12-17T09:00'), 'Tomorrow @ 9 AM');
	assert.equal(f('2026-12-19T09:00'), 'Saturday @ 9 AM');
	assert.equal(f('2027-01-05T09:00'), 'Tue, Jan 5, 2027');
	assert.equal(ext.formatSnoozedUntil({startUp: true}), 'Next Chrome Launch');
	ext.HOUR_FORMAT = 24;
	assert.equal(f('2026-12-16T15:00'), 'Today @ 15:00');
});
