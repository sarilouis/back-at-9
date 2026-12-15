"""Generate Back at 9's icon set as SVG files in icons/.

Usage: python tools/make_icons.py [output dir]
Then run tools/render_logo.py to update the PNG toolbar icons and the store logo.

Every icon is a single-colour line drawing on a 24px grid in rail blue. Pages can show them as
<img>, or recolour them with CSS: `.ic` in styles/common.css uses the file as a mask and paints
it in the current text colour (`<i class="ic" style="--i:url(../icons/choices/week.svg)"></i>`).
"""
import os, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')

INK, RAIL, NOW = '#14228A', '#3352F2', '#FF5B2E'


def line(body, sw=1.6):
	return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" '
			f'stroke="{RAIL}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{body}</svg>\n')


def write(name, content):
	path = os.path.join(OUT, name)
	os.makedirs(os.path.dirname(path), exist_ok=True)
	with open(path, 'w', newline='\n') as f:
		f.write(content)


def p(*ds, extra=''):
	return ''.join(f'<path d="{d}"{extra}/>' for d in ds)


WEEK = 'M3 19.5h18M3 17v2.5M6 17v2.5M9 17v2.5M12 17v2.5M15 17v2.5M18 17v2.5M21 17v2.5'


def tab(x, w, h, y=15.5):
	"""A browser tab's outline: open at the bottom, rounded on top."""
	return f'M{x} {y}V{y - h + 2}a2 2 0 0 1 2-2h{w - 4}a2 2 0 0 1 2 2V{y}'


# ---------------------------------------------------------------- snooze options (file names are the option ids)
C = {
	'startup': p('M8.4 7.3a6.2 6.2 0 1 0 7.2 0', 'M12 4.2v6.6'),
	'in-an-hour': '<circle cx="12" cy="12.5" r="7.5"/>' + p('M12 8.5v4l2.8 1.8'),
	'today-morning': p('M3 18.5h18', 'M7 18.5a5 5 0 0 1 10 0', 'M12 7.5v2.3M5.8 11.2l1.6 1.4M18.2 11.2l-1.6 1.4', 'M10 4.5 12 2.6l2 1.9'),
	'today-evening': p('M3 18.5h18', 'M8.5 18.5a3.5 3.5 0 0 1 7 0', 'M12 4v7.5M9.3 9l2.7 2.6L14.7 9'),
	'tom-morning': p('M3 18.5h18', 'M10.5 18.5a5 5 0 0 1 10 0', 'M15.5 8v2.3M19.5 11.3l-1.2 1.2M11.6 11.3l1.2 1.2', 'M3.5 10.5h3.8M5.6 8.6l1.9 1.9-1.9 1.9'),
	'tom-evening': p('M3 18.5h18', 'M12.5 18.5a3.3 3.3 0 0 1 6.6 0', 'M15.8 5v7M13.4 9.8l2.4 2.4 2.4-2.4', 'M3.5 10.5h3.8M5.6 8.6l1.9 1.9-1.9 1.9'),
	'weekend': p(WEEK, tab(16.5, 6, 9), 'M3 9.5h8M8.6 7.1 11 9.5l-2.4 2.4'),
	'monday': p(WEEK, tab(4, 5, 9), 'M20 9.5h-8M14.4 7.1 12 9.5l2.4 2.4'),
	'week': p(WEEK, 'M3 10h17M16.6 6.6 20 10l-3.4 3.4'),
	'month': p('M3.5 20V7.5a2.5 2.5 0 0 1 2.5-2.5h12a2.5 2.5 0 0 1 2.5 2.5V20', 'M2 20h20M3.5 9.5h17', 'M8 14.8h7.5M13 12.3l2.5 2.5-2.5 2.5'),
	'custom': p('M3 19.5h18M6 17v2.5M18 17v2.5', 'M12 19.5v-6') + '<circle cx="12" cy="8.5" r="4.2"/>' + p('M12 6.6v2l1.3.9'),
	'window': '<rect x="2.8" y="4.5" width="18.4" height="15" rx="2.5"/>' + p('M2.8 9.5h18.4', 'M5.5 9.5V8a1.5 1.5 0 0 1 1.5-1.5h3.5A1.5 1.5 0 0 1 12 8v1.5'),
	'selection': p('M2 19.5h20', 'M4 19.5v-6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v6', 'M6.5 8l1.7 1.7L12 6') + p('M13 19.5v-6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v6', extra=' opacity=".55"'),
	# the list of snoozed tabs: tabs parked on the rail
	'nap-room': p('M2 18.5h20', tab(3.5, 6, 6, 18.5), tab(10.5, 5, 9, 18.5), tab(16.5, 5, 4.5, 18.5)),
}
for k, v in C.items():
	write(f'choices/{k}.svg', line(v))

# ---------------------------------------------------------------- interface icons
U = {
	'repeat': p('M4 12.5V11a4 4 0 0 1 4-4h11.5M16.5 4l3 3-3 3', 'M20 11.5V13a4 4 0 0 1-4 4H4.5M7.5 20l-3-3 3-3'),
	'sun': p('M12 19V8.5M7.5 12.5 12 8l4.5 4.5', 'M4.5 4.5h15'),        # "open now" (bring back)
	'menu': ''.join(f'<circle cx="{x}" cy="12" r="1.3" fill="{RAIL}" stroke="none"/>' for x in (6, 12, 18)),
	'close': p('M7 7l10 10M17 7 7 17'),
	'search': '<circle cx="10.5" cy="10.5" r="6"/>' + p('M15 15l5 5'),
	'settings': p('M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9') + '<circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
	'keyboard': '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/>' + p('M6 10h.01M9.3 10h.01M12.6 10h.01M15.9 10h.01M18 10h.01M8 14h8'),
	'expand': p('M7 9.5 12 14.5l5-5'),
	'collapse': p('M7 14.5 12 9.5l5 5'),
	'dropdown': p('M7 9.5 12 14.5l5-5'),
	'snooze-again': p('M12 5v10.5M7.5 11 12 15.5 16.5 11', 'M4.5 19.5h15'),
	'open': p('M14 5h5v5M19 5l-8 8', 'M17 14v4a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V9a1.5 1.5 0 0 1 1.5-1.5H10'),
	'import': p('M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14'),
	'export': p('M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14'),
	'up-arrow': p('M12 21V4', 'M7.5 8.5 12 4l4.5 4.5'),
	'url': p('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
	'file': p('M6 3.5h8l4 4v13H6z', 'M13.5 3.5v4.5H18'),
	# a site without an icon: an empty tab
	'unknown': p(tab(4, 16, 11, 19), 'M2.5 19h19'),
}
for k, v in U.items():
	write(f'{k}.svg', line(v))

# ---------------------------------------------------------------- logo and toolbar icon
# The logo: a white browser tab on its strip, on an ink tile, with clock hands at nine and an orange hub.
TAB128 = 'M6 94H10a8 8 0 0 0 8-8V56a18 18 0 0 1 18-18H92a18 18 0 0 1 18 18V86a8 8 0 0 0 8 8H122V103H6Z'
LOGO = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">'
		f'<rect width="128" height="128" rx="28" fill="{INK}"/><path d="{TAB128}" fill="#fff"/>'
		f'<path d="M64 68V50M64 68H45" stroke="{INK}" stroke-width="9.5" stroke-linecap="round" fill="none"/>'
		f'<circle cx="64" cy="68" r="6.5" fill="{NOW}"/></svg>\n')
write('logo.svg', LOGO)


def toolbar(hub):
	# No tile: drawn on a 16px grid so it stays sharp in the toolbar
	return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">'
			f'<path d="M0 13.4H.3A1.2 1.2 0 0 0 1.5 12.2V6.4a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v5.8a1.2 1.2 0 0 0 1.2 1.2H16V15.4H0Z" fill="{RAIL}"/>'
			'<path d="M8 9.4V6.3M8 9.4H5" stroke="#fff" stroke-width="1.7" stroke-linecap="round" fill="none"/>'
			+ (f'<circle cx="8" cy="9.4" r="1.15" fill="{NOW}"/>' if hub else '') + '</svg>\n')


write('toolbar.svg', toolbar(True))


def brand(fill, cut, hub):
	# The mark in the pages' headers and the popup's footer: the toolbar tab with its hands and the orange hub,
	# in the page's own colours (the hands are cut in the page colour)
	return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">'
			f'<path d="M0 13.4H.3A1.2 1.2 0 0 0 1.5 12.2V6.4a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v5.8a1.2 1.2 0 0 0 1.2 1.2H16V15.4H0Z" fill="{fill}"/>'
			f'<path d="M8 9.4V6.3M8 9.4H5" stroke="{cut}" stroke-width="1.7" stroke-linecap="round" fill="none"/>'
			f'<circle cx="8" cy="9.4" r="1.15" fill="{hub}"/></svg>\n')


write('brand.svg', brand(RAIL, '#FFFFFF', NOW))
write('brand-dark.svg', brand('#7F95FF', '#0B0F26', '#FF7A4D'))
print('ok', len(C), len(U))
