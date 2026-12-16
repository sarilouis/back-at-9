# Checks the translations in _locales: every message the code and pages ask for is in English (the default), no
# English message is left unused, and each translation has the same placeholders as its English message.
# Python 3 only, nothing to install.
#
#   python -m unittest discover -s tools/tests -p "test_*.py"
#
# Keys the code uses are found by these patterns, so write them as plain strings: t('key'), tn('key', n), tNodes('key'),
# data-i18n="key" (and data-i18n-title, -placeholder, -aria-label, -alt, -nodes), __MSG_key__ in manifest.json.

import glob
import json
import os
import re
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LOCALES = os.path.join(ROOT, '_locales')
PLURAL = ('zero', 'one', 'two', 'few', 'many', 'other')
USES = re.compile(r'''\b(t|tn|tNodes)\(\s*['"`]([\w@]+)['"`]|data-i18n(?:-[a-z-]+)?=["'\\]+([\w@]+)|__MSG_(\w+)__''')
rel = lambda pattern: sorted(os.path.relpath(f, ROOT) for f in glob.glob(os.path.join(ROOT, pattern)))
SOURCES = ['manifest.json'] + rel('html/*.html') + [f for f in rel('scripts/*.js') if not f.endswith('.min.js')]


def load(locale):
	with open(os.path.join(LOCALES, locale, 'messages.json'), encoding='utf-8') as f:
		return json.load(f)


def placeholders(entry):
	return sorted(k.lower() for k in entry.get('placeholders', {}))


def used_keys():
	keys = {}
	for path in SOURCES:
		with open(os.path.join(ROOT, path), encoding='utf-8') as f:
			for fn, a, b, c in USES.findall(f.read()):
				key = a or b or c
				if fn == 'tn':
					keys.setdefault(f'{key}_one', path)
					keys.setdefault(f'{key}_other', path)
				else:
					keys.setdefault(key, path)
	return keys


class LocalesTest(unittest.TestCase):
	@classmethod
	def setUpClass(cls):
		cls.en = load('en')
		cls.locales = sorted(os.listdir(LOCALES))

	def test_english_is_the_default(self):
		with open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8') as f:
			self.assertEqual(json.load(f)['default_locale'], 'en')

	def test_messages_are_well_formed(self):
		for locale in self.locales:
			for key, entry in load(locale).items():
				where = f'{locale}: {key}'
				self.assertRegex(key, r'^\w+$', where)
				self.assertIsInstance(entry.get('message'), str, where)
				named = set(n.lower() for n in re.findall(r'\$(\w+)\$', entry['message']))
				if locale != 'en' and key.rpartition('_')[2] in PLURAL:
					# a plural form may leave out the number ("one" written as a word)
					self.assertLessEqual(named, set(placeholders(entry)), f'{where}: uses a placeholder it does not define')
				else:
					self.assertEqual(named, set(placeholders(entry)), f'{where}: placeholders used and defined differ')
				for p in entry.get('placeholders', {}).values():
					self.assertRegex(p['content'], r'^\$\d$', where)

	def test_every_key_the_code_uses_is_in_english(self):
		for key, path in used_keys().items():
			if not key.startswith('@@') and key not in self.en:
				self.fail(f'{path} uses {key}, which _locales/en/messages.json does not have')

	def test_no_unused_english_messages(self):
		used = used_keys()
		for key in self.en:
			self.assertIn(key, used, f'_locales/en: {key} is not used')

	def test_translations_match_english(self):
		for locale in self.locales:
			if locale == 'en':
				continue
			for key, entry in load(locale).items():
				base, _, cat = key.rpartition('_')
				en = self.en.get(key) or (cat in PLURAL and self.en.get(f'{base}_other'))
				self.assertTrue(en, f'{locale}: {key} is not an English message')
				self.assertEqual(placeholders(entry), placeholders(en), f'{locale}: {key} has other placeholders than English')


if __name__ == '__main__':
	unittest.main()
