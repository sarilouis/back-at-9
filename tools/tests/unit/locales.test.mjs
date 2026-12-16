// Every translation in _locales: plural forms for the language's plural rules, Day.js patterns made of Day.js tokens, and
// the shared helpers (choices, times, counts, window titles, search) running in that language without a missing message.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {load, settle, i18n} from './harness.mjs';

const LOCALES = path.resolve(path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1'), '..', '..', '..', '_locales');
const read = l => JSON.parse(fs.readFileSync(path.join(LOCALES, l, 'messages.json'), 'utf-8'));
const en = read('en');
const languages = fs.readdirSync(LOCALES).filter(l => l !== 'en');
const PLURAL = /^(.*)_(zero|one|two|few|many|other)$/;
// a plural message has _one and _other in English (nap_repeat_other alone is just a name)
const pluralBases = Object.keys(en).map(k => k.match(PLURAL)).filter(m => m && m[2] === 'other' && en[m[1] + '_one']).map(m => m[1]);
// what Day.js formats: tokens, and [literal text]
const TOKENS = /\[[^\]]*\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|dd|d|HH|H|hh|h|mm|m|ss|s|A|a/g;

for (const l of languages) {
	const messages = read(l), tag = l.replace('_', '-');
	test(`${l}: every plural message has the forms the language needs`, () => {
		const forms = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
		for (const base of pluralBases) {
			if (!Object.keys(messages).some(k => k.startsWith(base + '_'))) continue;	// left in English
			for (const f of forms) assert.ok(messages[`${base}_${f}`], `${base}_${f}`);
		}
	});
	test(`${l}: date patterns are Day.js patterns`, () => {
		for (const [k, v] of Object.entries(messages)) {
			if (!/(^|_)fmt_/.test(k)) continue;
			// a placeholder ($TIME$) is filled with another pattern before Day.js sees it
			assert.doesNotMatch(v.message.replace(/\$\w+\$/g, '').replace(TOKENS, ''), /\p{L}/u, `${k}: letters outside [brackets] that aren't tokens: ${v.message}`);
		}
	});
	test(`${l}: messages fill in their placeholders`, () => {
		const {getMessage} = i18n(tag);
		for (const k of Object.keys(messages)) assert.doesNotMatch(getMessage(k, ['1', '2', '3', '4']), /\$[A-Za-z_]\w*\$/, k);
	});
	test(`${l}: the shared helpers run in this language`, async () => {
		const ext = load({now: '2026-12-16T10:00', locale: tag});
		await settle();
		const warned = [];
		ext.console.warn = (...a) => warned.push(a.join(' '));
		const choices = await ext.getChoices();
		for (const c of Object.values(choices)) assert.ok(c.label && !/_/.test(c.label), JSON.stringify(c.label));
		const now = ext.Date.now(), tabs = [{url: 'https://a.example.com/x'}, {url: 'https://b.example.com/y'}];
		const out = [ext.formatWhen(now + 864e5), ext.formatDay(now - 3 * 864e5), ext.formatClock(now), ext.getWindowTitle(tabs), ext.getWindowTitle(tabs, true), ext.getTabCountLabel(tabs), ext.getSiteCountLabel(tabs), ext.getOrdinal(3)];
		for (const s of out) assert.ok(s && !/(^|\s)(core|bg|sync)_\w+/.test(s), s);
		assert.ok(ext.searchEntry({id: 'a', title: 'Report', url: 'https://example.com', wakeUpTime: now + 1000, timeCreated: now}, ext.getSearchWords('report')));
		assert.deepEqual(warned, [], 'no missing messages');
	});
}
