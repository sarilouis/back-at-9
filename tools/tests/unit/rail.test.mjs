// The time rail's segments, positions and stacks (rail.js)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle, fmt} from './harness.mjs';

const ext = load({now: '2026-12-16T10:00'});
await settle();
const d = s => ext.dayjs(s);

test('railSegments: Today, Tomorrow, This week, Next week, Later, following the week start', () => {
	ext.applyWeekStart(1);
	const segs = ext.railSegments(d('2026-12-16T10:00'));
	assert.deepEqual([...segs.map(s => s.key)], ['today', 'tomorrow', 'this_week', 'next_week', 'later']);
	assert.equal(fmt(d(segs[1].start)), 'Thu 17 Dec 00:00');
	assert.equal(fmt(d(segs[2].start)), 'Fri 18 Dec 00:00');
	assert.equal(fmt(d(segs[3].start)), 'Mon 21 Dec 00:00');
	assert.equal(fmt(d(segs[4].start)), 'Mon 28 Dec 00:00');
	assert.ok(d(segs[4].end).diff(d(segs[4].start), 'd') >= 30, 'Later covers at least 30 days');
	for (let i = 1; i < segs.length; i++) assert.equal(segs[i].start, segs[i - 1].end, 'segments are contiguous');
	ext.applyWeekStart(0);
	assert.equal(fmt(d(ext.railSegments(d('2026-12-16T10:00'))[3].start)), 'Sun 20 Dec 00:00');
});

test('railSegments: no "This week" when tomorrow is the last day of the week', () => {
	ext.applyWeekStart(1);
	const segs = ext.railSegments(d('2026-12-19T10:00'));	// Saturday; Sunday is tomorrow
	assert.deepEqual([...segs.map(s => s.key)], ['today', 'tomorrow', 'next_week', 'later']);
	assert.equal(fmt(d(segs[2].start)), 'Mon 21 Dec 00:00');
	// on the last day of the week, tomorrow is already next week: Next week starts after it
	const sunday = ext.railSegments(d('2026-12-20T10:00'));
	assert.deepEqual([...sunday.map(s => s.key)], ['today', 'tomorrow', 'next_week', 'later']);
	assert.equal(fmt(d(sunday[2].start)), 'Tue 22 Dec 00:00');
	const friday = ext.railSegments(d('2026-12-18T10:00'));
	assert.deepEqual([...friday.map(s => s.key)], ['today', 'tomorrow', 'this_week', 'next_week', 'later']);
	ext.applyWeekStart(0);
});

test('railSegments: Later stretches to the furthest tab', () => {
	const far = d('2027-06-01T00:00').valueOf();
	const segs = ext.railSegments(d('2026-12-16T10:00'), far);
	assert.equal(segs.at(-1).end, far);
});

test('railX: 0 at now, 1 at the end, increasing in between', () => {
	const now = d('2026-12-16T10:00'), segs = ext.railSegments(now);
	assert.equal(ext.railX(now.subtract(1, 'h').valueOf(), segs), 0);
	assert.equal(ext.railX(now.add(5, 'y').valueOf(), segs), 1);
	const xs = [1, 5, 20, 40, 100, 200, 500, 900].map(h => ext.railX(now.add(h, 'h').valueOf(), segs));
	for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1], `${xs[i]} > ${xs[i - 1]}`);
	assert.equal(ext.railX(segs[1].start, segs), 1 / segs.length, 'tomorrow starts at its segment\'s left edge');
});

test('railCluster: chips that would touch stack together', () => {
	const items = [{x: 0.5, id: 'b'}, {x: 0.1, id: 'a'}, {x: 0.505, id: 'c'}, {x: 0.9, id: 'd'}];
	const out = ext.railCluster(items, 360);
	assert.deepEqual([...out.map(c => c.items.map(i => i.id).join(''))], ['a', 'bc', 'd']);
	assert.ok(Math.abs(out[1].px - 0.5025 * 360) < 1e-9, 'a stack sits at its chips\' average');
	assert.equal(ext.railCluster([], 360).length, 0);
});
