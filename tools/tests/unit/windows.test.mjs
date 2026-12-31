// "The window you're using" (common.js getTargetWindow): where tabs come back when their own window can't be used
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load, settle} from './harness.mjs';

const NOW = '2026-12-16T10:00:00';
const win = (id, fields = {}) => ({id, type: 'normal', focused: false, incognito: false, ...fields});
// As a browser lists them: in the order they were opened. 3 is the newest.
const WINDOWS = [win(1), win(2), win(3)];
const PRIVATE = [win(1), win(2), win(8, {incognito: true}), win(9, {incognito: true}), win(3)];
const NONE = new Error('No window');

async function background(windows, {lastFocused = NONE, used = [], local = {}} = {}) {
	const ext = load({now: NOW, scripts: ['common.js', 'sync.js', 'background.js'], local, answers: {'windows.getAll': windows, 'windows.getLastFocused': lastFocused}});
	await settle();
	const [focusChanged] = ext.calls.filter(c => c.api === 'windows.onFocusChanged.addListener').map(c => c.args[0]);
	await Promise.all(used.map(id => focusChanged(id)));	// all at once, as quick switches arrive
	return ext;
}
const target = async (ext, incognito) => (await ext.getTargetWindow(incognito))?.id;

test('the focused window wins', async () => {
	const ext = await background([win(1), win(2, {focused: true}), win(3)], {lastFocused: win(1), used: [2, 1]});
	assert.equal(await target(ext), 2);
});

test('in another app: the window the browser says was used last, not the newest', async () => {
	assert.equal(await target(await background(WINDOWS, {lastFocused: win(1)})), 1);
});

test('in another app, no answer from the browser: the last one noted; leaving the browser is not a window', async () => {
	const ext = await background(WINDOWS, {used: [3, 1, 2, -1]});
	assert.equal(await target(ext), 2);
	assert.equal(JSON.stringify(await ext.getUsedWindows()), '[2,1,3]');
});

test('the browser answers with a popup: the last normal window noted', async () => {
	assert.equal(await target(await background(WINDOWS, {lastFocused: win(7, {type: 'popup'}), used: [3, 1, 7]})), 1);
});

test('the last window used has closed: the one used before it', async () => {
	assert.equal(await target(await background(WINDOWS, {used: [3, 1, 2, 5]})), 2);
});

test('private and normal windows are kept apart, whichever was used last', async () => {
	const ext = await background(PRIVATE, {lastFocused: win(8, {incognito: true}), used: [9, 1, 8]});
	assert.equal(await target(ext), 1);
	assert.equal(await target(ext, true), 8);
	const normalLast = await background(PRIVATE, {lastFocused: win(2), used: [9, 8, 2]});
	assert.equal(await target(normalLast), 2);
	assert.equal(await target(normalLast, true), 8);
});

test('nothing known: the newest window; no window of that kind: none', async () => {
	const ext = await background(WINDOWS);
	assert.equal(await target(ext), 3);
	assert.equal(await target(ext, true), undefined);
	assert.equal(await target(await background([win(4)])), 4);
});

test('the windows noted are kept short, each once', async () => {
	const ext = await background(WINDOWS, {used: [...Array(60).keys(), 59, 58]});
	const used = await ext.getUsedWindows();
	assert.equal(used.length, 50);
	assert.equal(new Set(used).size, 50);
	assert.equal(JSON.stringify(used.slice(0, 3)), '[58,59,57]');
});

test('a due tab whose window has closed comes back in the window used last', async () => {
	const snoozed = [{id: 'due', title: 'due', url: 'https://example.com/due', wakeUpTime: Date.parse(NOW) - 1000, timeCreated: 1, windowId: 5, browserSession: 'earlier'}];
	const ext = await background(WINDOWS, {used: [3, 1], local: {snoozed, snoozedOptions: {comeBack: 'same'}}});
	await ext.wakeMeUp(await ext.getSnoozedTabs());
	const created = ext.calls.filter(c => c.api === 'tabs.create').map(c => c.args[0]);
	assert.equal(created.length, 1);
	assert.equal(created[0].windowId, 1);
});
