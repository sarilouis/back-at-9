# Translating Back at 9

Back at 9 uses the browsers' own extension translations (`chrome.i18n`), so the same files work in Chrome, Edge and Firefox. The browser picks the language from its own language setting; anything a translation leaves out is shown in English.

## Adding a language

1. Copy `_locales/en/messages.json` to `_locales/<code>/messages.json`, where `<code>` is the language as the browsers name it: `de`, `fr`, `pt_BR`, `zh_CN`… ([Chrome's list](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales)). Use an underscore, not a hyphen.
2. Translate each `message`. Leave the keys, the `description`s and the `placeholders` as they are; the descriptions say where each message appears and what to watch for. You can delete messages you don't translate: they stay English.
3. Run the checks (below), then load the folder as an unpacked extension with the browser set to that language.

### Things to know

- **Placeholders** such as `$WHEN$` or `$COUNT$` are filled in by the extension. Keep them, in whatever place your language needs; don't translate them.
- **Plurals.** A message ending in `_one` / `_other` (such as `core_tab_count_one`, `core_tab_count_other`) is chosen by number. Add the forms your language needs, named after the [Unicode plural categories](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html): `_zero`, `_one`, `_two`, `_few`, `_many`, `_other`. `_other` is required; English only has `_one` and `_other`.
- **Date and time patterns.** Messages whose description says "Day.js format pattern" are patterns, not text: `ddd` is a short weekday, `D` the day of the month, `MMM` a short month, `h:mm a` a 12-hour time, `HH:mm` a 24-hour one. Reorder them for your language (`D MMM`, `MMM D`…). Text in `[brackets]` is printed as it is. Day and month names come from the browser in your language, so you don't translate them.
- **Back at 9** is the name. Keep it as it is.
- A literal dollar sign is written `$$`.
- Right-to-left languages (Arabic, Hebrew, Persian, Urdu) get `dir="rtl"` on every page; the layout hasn't been checked in right to left yet.
- The store listings (`store/`) aren't part of `_locales`; the name and the short description in `extName` and `extDescription` are what the browsers show on their extensions pages.

## Checks

```
python -m unittest discover -s tools/tests -p "test_locales.py"
```

checks every language's file: valid JSON, that each message uses exactly the placeholders it defines, and that a translation has the same placeholders as the English message. It also checks that every message the code asks for is in English and that no English message is left unused.

To see a language in the unit tests, load the scripts with it: `load({locale: 'de'})` (see `tools/tests/unit/harness.mjs`).

## For developers

All the words people see are in `_locales/en/messages.json`. In code:

| | |
|-|-|
| `t('key', a, b)` | the message, with its placeholders `$1`, `$2`… filled with `a`, `b` |
| `tn('key', n, a)` | the plural form of `key` for `n` (`key_one`, `key_other`…); `$1` is `n`, `$2` is `a` |
| `tNodes('key', node…)` | the message as a fragment, with page elements in its placeholders (a link in a sentence) |
| `escapeHTML(s)` | for a translation that goes into an HTML string |
| `data-i18n="key"` | in a page: sets the element's text; also `data-i18n-title`, `-placeholder`, `-aria-label`, `-alt` |
| `data-i18n-text="key"` | in a page: sets only the element's own words, keeping its child elements (a hint, an icon) |
| `data-i18n-nodes="key"` | in a page: the message around the element's own child elements, in order |
| `data-i18n-keywords="key"` | Settings: extra words its search finds a setting by |

Write keys as plain strings (`t('popup_close')`, never `t('popup_' + name)`): the test finds them that way. Give every message a `description` for translators, use whole sentences with placeholders rather than pieces put together, and plural messages for counts. Keys start with the part of the extension they belong to: `core_`, `bg_`, `popup_`, `nap_`, `rail_`, `settings_`, `rise_`, `sync_`, and `command_` for the keyboard shortcuts' names in `manifest.json`.
