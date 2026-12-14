"""Generate Back at 9's icon set as SVG files in icons/.

Usage: python tools/make_icons.py [output dir]
Then run tools/render_logo.py to update the PNG toolbar icons.
"""
import math, os, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
O = '#33344a'          # outline
YEL, PINK, ORA = '#F3B845', '#DF4E76', '#F28C4E'
SKY, LAV, MINT = '#8EC9F0', '#B9A7E8', '#7FCFAE'
CREAM, BROWN, SAND = '#FFF4DE', '#B07A52', '#F6DDA8'
SW = 'stroke="%s" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"' % O


def svg(body, vb='0 0 64 64'):
	return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>\n'


# Width and height of the PNG each icon replaced, so pages that size images by their natural size keep their layout.
# Icons not listed had no fixed size before either.
SIZES = {'close': (64, 64), 'collapse': (64, 64), 'expand': (64, 64), 'menu': (64, 64), 'settings': (36, 36),
		 'sun': (128, 128), 'keyboard': (128, 84), 'unknown': (128, 128), 'file': (92, 92)}


def write(name, content):
	key = os.path.basename(name)[:-4]
	size = (128, 128) if name.startswith('choices/') else SIZES.get(key)
	if size:
		content = content.replace('<svg ', f'<svg width="{size[0]}" height="{size[1]}" ', 1)
	path = os.path.join(OUT, name)
	os.makedirs(os.path.dirname(path), exist_ok=True)
	with open(path, 'w', newline='\n') as f:
		f.write(content)


def star(cx, cy, r, fill=YEL):
	k = r * 0.32
	d = f'M{cx} {cy-r}Q{cx+k} {cy-k} {cx+r} {cy}Q{cx+k} {cy+k} {cx} {cy+r}Q{cx-k} {cy+k} {cx-r} {cy}Q{cx-k} {cy-k} {cx} {cy-r}Z'
	return f'<path d="{d}" fill="{fill}" {SW.replace("2.5", "1.5")}/>'


def pillow(x, y, w, h, fill, stroke=O, sw=2.5, extra=''):
	"""A pillow: pinched corners, gently concave sides."""
	ix, iy = w * 0.12, h * 0.16
	d = (f'M{x} {y}Q{x+w/2} {y+iy} {x+w} {y}'
		 f'Q{x+w-ix} {y+h/2} {x+w} {y+h}'
		 f'Q{x+w/2} {y+h-iy} {x} {y+h}'
		 f'Q{x+ix} {y+h/2} {x} {y}Z')
	return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" {extra}/>'


def zed(x, y, s, stroke=O, sw=2.5):
	return f'<path d="M{x} {y}h{s}l{-s} {s}h{s}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'


def calendar(header, content, back=None):
	b = ''
	if back:
		b = f'<rect x="13" y="6" width="44" height="40" rx="6" fill="{back}" {SW}/>'
	return (b +
		f'<rect x="7" y="13" width="48" height="44" rx="6" fill="#fff" {SW}/>'
		f'<path d="M7 27V19a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v8Z" fill="{header}" {SW}/>'
		f'<rect x="17" y="8" width="5" height="10" rx="2.5" fill="{O}"/>'
		f'<rect x="40" y="8" width="5" height="10" rx="2.5" fill="{O}"/>' + content)


def dots(rows, cols, x0, y0, dx, dy, fill='#d9dae4', r=2.2, special=None):
	out = ''
	for i in range(rows):
		for j in range(cols):
			f = special(i, j) if special else None
			out += f'<circle cx="{x0+j*dx:.1f}" cy="{y0+i*dy:.1f}" r="{r}" fill="{f or fill}"/>'
	return out


def rays(cx, cy, r1, r2, angles, color, sw=3):
	out = ''
	for a in angles:
		t = math.radians(a)
		out += (f'<line x1="{cx+r1*math.cos(t):.1f}" y1="{cy-r1*math.sin(t):.1f}" '
				f'x2="{cx+r2*math.cos(t):.1f}" y2="{cy-r2*math.sin(t):.1f}" stroke="{color}" stroke-width="{sw}" stroke-linecap="round"/>')
	return out


def crescent(c1, r1, c2, r2):
	(x1, y1), (x2, y2) = c1, c2
	d = math.hypot(x2 - x1, y2 - y1)
	a = (r1**2 - r2**2 + d**2) / (2 * d)
	h = math.sqrt(r1**2 - a**2)
	mx, my = x1 + a * (x2 - x1) / d, y1 + a * (y2 - y1) / d
	p = (mx + h * (y2 - y1) / d, my - h * (x2 - x1) / d)
	q = (mx - h * (y2 - y1) / d, my + h * (x2 - x1) / d)
	return (f'M{p[0]:.2f} {p[1]:.2f}A{r1} {r1} 0 1 0 {q[0]:.2f} {q[1]:.2f}'
			f'A{r2} {r2} 0 0 1 {p[0]:.2f} {p[1]:.2f}Z')


# ---------------------------------------------------------------- snooze choices
C = {}

C['startup'] = svg(
	f'<circle cx="32" cy="32" r="26" fill="{MINT}" {SW}/>'
	'<path d="M32 15v15" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>'
	'<path d="M22.8 21.5a14 14 0 1 0 18.4 0" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>')

C['in-an-hour'] = svg(
	f'<path d="M19 12C19 25 28.5 28 28.5 32S19 39 19 52H45C45 39 35.5 36 35.5 32S45 25 45 12Z" fill="#EAF5FD" {SW}/>'
	f'<path d="M23.5 18H40.5C39.5 24 34 27 32 29.5 30 27 24.5 24 23.5 18Z" fill="{YEL}"/>'
	f'<path d="M22.5 50C23.5 44 29 41.5 32 41 35 41.5 40.5 44 41.5 50Z" fill="{YEL}"/>'
	f'<line x1="32" y1="30" x2="32" y2="41" stroke="{YEL}" stroke-width="1.6"/>'
	f'<rect x="13" y="6" width="38" height="7" rx="3.5" fill="{BROWN}" {SW}/>'
	f'<rect x="13" y="51" width="38" height="7" rx="3.5" fill="{BROWN}" {SW}/>')


def sun_scene(color, ray_color, arrow_up, sink=0):
	cy = 44 + sink
	sun = (f'<clipPath id="h"><rect x="0" y="0" width="64" height="44"/></clipPath><g clip-path="url(#h)">'
		   f'<circle cx="32" cy="{cy}" r="20" fill="{color}" {SW}/></g>')
	arrow = 'M32 3v11M26.5 9l5.5 5.5 5.5-5.5' if not arrow_up else 'M32 14.5V3M26.5 8.5l5.5-5.5 5.5 5.5'
	return svg(
		rays(32, cy, 25, 30, [22, 52, 128, 158], ray_color, 3.5) + sun +
		f'<rect x="4" y="44" width="56" height="14" rx="4" fill="{SKY}" {SW}/>'
		f'<path d="M13 51H27M37 51H51" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
		f'<path d="{arrow}" fill="none" stroke="{ray_color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')


C['today-morning'] = sun_scene(YEL, ORA, True)
C['today-evening'] = sun_scene(ORA, PINK, False, sink=6)

C['tom-morning'] = svg(
	f'<path d="M7 21a11 11 0 0 1 14-14Z" fill="{YEL}" {SW}/>'
	f'<path d="M57 21a11 11 0 0 0-14-14Z" fill="{YEL}" {SW}/>'
	f'<path d="M17 52l-4 6M47 52l4 6" stroke="{O}" stroke-width="3" stroke-linecap="round"/>'
	f'<rect x="29" y="9" width="6" height="6" rx="1.5" fill="{O}"/>'
	f'<circle cx="32" cy="35" r="21" fill="{PINK}" {SW}/>'
	f'<circle cx="32" cy="35" r="15.5" fill="{CREAM}" {SW}/>'
	f'<path d="M32 35V25M32 35l7 4" stroke="{O}" stroke-width="3" stroke-linecap="round"/>'
	f'<circle cx="32" cy="35" r="2" fill="{O}"/>')

C['tom-evening'] = svg(
	f'<path d="{crescent((29, 35), 22, (42, 24), 18)}" fill="{LAV}" {SW}/>' +
	star(52, 48, 6) + star(47, 9, 4.5) + star(56, 24, 3.5))

C['weekend'] = svg(
	'<defs><clipPath id="c"><path d="M8 32A24 23 0 0 1 56 32A8 5 0 0 1 40 32A8 5 0 0 1 24 32A8 5 0 0 1 8 32Z"/></clipPath></defs>'
	f'<path d="M9 58Q32 47 55 58Z" fill="{SAND}" {SW}/>'
	f'<line x1="32" y1="14" x2="32" y2="54" stroke="{O}" stroke-width="3" stroke-linecap="round"/>'
	f'<path d="M8 32A24 23 0 0 1 56 32A8 5 0 0 1 40 32A8 5 0 0 1 24 32A8 5 0 0 1 8 32Z" fill="{PINK}"/>'
	f'<g clip-path="url(#c)" fill="#fff"><path d="M32 8L19 40H27Z"/><path d="M32 8L45 40H37Z" fill="{YEL}"/></g>'
	f'<path d="M8 32A24 23 0 0 1 56 32A8 5 0 0 1 40 32A8 5 0 0 1 24 32A8 5 0 0 1 8 32Z" fill="none" {SW}/>'
	f'<circle cx="32" cy="8" r="2.5" fill="{O}"/>')

C['monday'] = svg(
	f'<path d="M24 20V15a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v5" fill="none" stroke="{O}" stroke-width="3"/>'
	f'<rect x="7" y="20" width="50" height="35" rx="6" fill="{BROWN}" {SW}/>'
	f'<path d="M7 35Q32 41 57 35" fill="none" {SW}/>'
	f'<rect x="27.5" y="32" width="9" height="9" rx="2" fill="{YEL}" {SW}/>')

C['week'] = svg(calendar(SKY,
	dots(1, 7, 13.5, 33, 5.8, 0) +
	f'<rect x="10" y="38.5" width="42" height="7" rx="3.5" fill="{SKY}"/>' +
	dots(1, 7, 13.5, 42, 5.8, 0, fill='#fff') +
	dots(1, 7, 13.5, 51, 5.8, 0)))

C['month'] = svg(calendar(PINK,
	dots(3, 5, 14.5, 34, 8.2, 8.5, fill='#f6c4d2') +
	f'<circle cx="47.3" cy="51" r="5" fill="none" stroke="{PINK}" stroke-width="2.2"/>',
	back='#f6c4d2'))

C['custom'] = svg(calendar(YEL,
	dots(3, 5, 14.5, 34, 8.2, 8.5, special=lambda i, j: 'none' if (i >= 1 and j >= 3) else None) +
	f'<circle cx="47" cy="47" r="12" fill="#fff" {SW}/>'
	f'<path d="M47 47V40.5M47 47l4.5 2.5" stroke="{O}" stroke-width="2.5" stroke-linecap="round"/>'))

C['window'] = svg(
	f'<rect x="6" y="10" width="52" height="44" rx="6" fill="#fff" {SW}/>'
	f'<path d="M6 23V16a6 6 0 0 1 6-6h40a6 6 0 0 1 6 6v7Z" fill="{SKY}" {SW}/>'
	f'<circle cx="13" cy="16.5" r="2" fill="{O}"/><circle cx="19.5" cy="16.5" r="2" fill="{O}"/><circle cx="26" cy="16.5" r="2" fill="{O}"/>'
	'<path d="M14 31H44M14 38H50M14 45H36" stroke="#d9dae4" stroke-width="3.5" stroke-linecap="round"/>')

C['selection'] = svg(
	f'<rect x="20" y="6" width="38" height="30" rx="5" fill="{LAV}" {SW}/>'
	f'<rect x="13" y="15" width="38" height="30" rx="5" fill="{SKY}" {SW}/>'
	f'<rect x="6" y="24" width="38" height="30" rx="5" fill="#fff" {SW}/>'
	f'<path d="M16 39l5 5 10-11" fill="none" stroke="{MINT}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>')

C['nap-room'] = svg(
	pillow(6, 24, 46, 32, '#EDE7FB') +
	f'<path d="M14 40Q29 44 44 40" fill="none" stroke="{LAV}" stroke-width="2.5" stroke-linecap="round"/>' +
	zed(41, 6, 8, stroke=PINK, sw=3) + zed(53, 15, 6, stroke=PINK, sw=2.6))

for k, v in C.items():
	write(f'choices/{k}.svg', v)

# ---------------------------------------------------------------- interface icons (black, so CSS filters can recolour them)
K = 'stroke="#000" fill="none" stroke-linecap="round" stroke-linejoin="round"'
U = {}
U['close'] = svg(f'<path d="M14 14L50 50M50 14L14 50" {K} stroke-width="7"/>')
U['collapse'] = svg('<rect x="4" y="4" width="56" height="56" rx="12" fill="#333"/><path d="M19 32H45" stroke="#fff" stroke-width="6" stroke-linecap="round"/>')
U['expand'] = svg('<rect x="4" y="4" width="56" height="56" rx="12" fill="#333"/><path d="M19 32H45M32 19V45" stroke="#fff" stroke-width="6" stroke-linecap="round"/>')
U['menu'] = svg('<circle cx="32" cy="11" r="6.5"/><circle cx="32" cy="32" r="6.5"/><circle cx="32" cy="53" r="6.5"/>')


def gear(cx, cy, ro, ri, teeth):
	pts = []
	for i in range(teeth):
		base = 2 * math.pi * i / teeth
		step = 2 * math.pi / teeth
		for frac, r in ((-0.25, ri), (-0.16, ro), (0.16, ro), (0.25, ri)):
			a = base + frac * step
			pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
	d = 'M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in pts) + 'Z'
	return d


U['settings'] = svg(f'<path d="{gear(32, 32, 28, 21, 8)}" {K} stroke-width="4.5"/><circle cx="32" cy="32" r="8.5" {K} stroke-width="4.5"/>')
U['sun'] = svg(rays(32, 32, 19, 27, range(0, 360, 45), '#F7A928', 5) + '<circle cx="32" cy="32" r="13" fill="#F7A928"/>')
U['keyboard'] = svg(
	f'<rect x="3" y="3" width="58" height="36" rx="7" {K} stroke-width="4"/>' +
	''.join(f'<rect x="{x}" y="{y}" width="6" height="5" rx="1.5"/>' for y in (11, 19) for x in (11, 19.5, 28, 36.5, 45)) +
	'<rect x="17" y="28" width="30" height="5" rx="2"/>', vb='0 0 64 42')
U['unknown'] = svg('<circle cx="32" cy="32" r="27" fill="none" stroke="#333" stroke-width="4.5" stroke-dasharray="9 7.5" stroke-linecap="round"/>')
U['dropdown'] = svg(f'<path d="M10 22L32 44L54 22" {K} stroke-width="6"/>')
U['file'] = svg(f'<path d="M14 6H38L52 20V58H14Z" stroke="#df4e76" fill="none" stroke-width="5" stroke-linejoin="round"/><path d="M37 7V21H51" stroke="#df4e76" fill="none" stroke-width="5" stroke-linejoin="round"/>')
U['search'] = svg('<circle cx="27" cy="27" r="18" fill="none" stroke="#BBB" stroke-width="8"/><path d="M40 40L57 57" stroke="#BBB" stroke-width="9" stroke-linecap="round"/>')
U['up-arrow'] = svg(f'<path d="M32 60V12" {K} stroke-width="2.5" stroke-dasharray="5 5"/><path d="M24 16L32 6L40 16" {K} stroke-width="2.5"/>')
U['url'] = svg(
	f'<g transform="rotate(-45 32 32)" {K} stroke-width="5">'
	'<rect x="6" y="23" width="28" height="18" rx="9"/><rect x="30" y="23" width="28" height="18" rx="9"/></g>')

for k, v in U.items():
	write(f'{k}.svg', v)

# ---------------------------------------------------------------- logo
LOGO = svg(
	'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
	f'<stop offset="0" stop-color="{YEL}"/><stop offset="1" stop-color="{PINK}"/></linearGradient></defs>'
	'<rect width="512" height="512" rx="116" fill="url(#g)"/>'
	+ pillow(84, 204, 344, 224, '#fff', stroke='#fff', sw=24)
	+ '<path d="M150 330Q256 358 362 330" fill="none" stroke="#f3c6d3" stroke-width="22" stroke-linecap="round"/>'
	+ zed(300, 76, 62, stroke='#fff', sw=24) + zed(392, 132, 40, stroke='#fff', sw=20),
	vb='0 0 512 512')
write('logo.svg', LOGO)
print('ok', len(C), len(U))
