"""Render icons/logo.svg and icons/toolbar*.svg to the PNG icons (icons/ext-icon-*.png, store/logo-300x300.png).
icons/toolbar-dark.svg becomes ext-icon-16-dark.png and ext-icon-32-dark.png, for dark toolbars.

Needs Pillow (pip install pillow) and Chrome, Chromium or Edge.
Usage: python tools/render_logo.py [path to browser]
"""
import os, shutil, subprocess, sys, tempfile, time
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CANDIDATES = [
	r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
	r'C:\Program Files\Google\Chrome\Application\chrome.exe',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge',
]


def find_browser():
	if len(sys.argv) > 1:
		return sys.argv[1]
	for c in CANDIDATES:
		if os.path.isfile(c) or shutil.which(c):
			return c
	sys.exit('No Chrome, Chromium or Edge found; pass the browser path as an argument.')


def render(browser, tmp, name):
	"""Screenshot icons/<name> at 512x512 with a transparent background."""
	svg = os.path.abspath(os.path.join(ROOT, 'icons', name))
	page = os.path.join(tmp, name + '.html')
	with open(page, 'w') as f:
		f.write(f"<html><body style='margin:0'><img src='file:///{svg.replace(os.sep, '/')}' width=512 height=512></body></html>")
	shot = os.path.join(tmp, name + '.png')
	subprocess.run([browser, '--headless=new', '--disable-gpu', f'--user-data-dir={os.path.join(tmp, "profile")}',
					'--hide-scrollbars', '--default-background-color=00000000', '--window-size=512,512',
					f'--screenshot={shot}', 'file:///' + page.replace(os.sep, '/')], check=True)
	# Edge on Windows can return before the screenshot is written
	for _ in range(100):
		if os.path.isfile(shot) and os.path.getsize(shot):
			break
		time.sleep(0.2)
	time.sleep(0.5)
	return Image.open(shot).convert('RGBA').crop((0, 0, 512, 512))


def main():
	browser = find_browser()
	with tempfile.TemporaryDirectory() as tmp:
		# 16 and 32 px: the toolbar glyph without a tile, orange hub included; 48 and 128 px: the tiled logo
		toolbar = render(browser, tmp, 'toolbar.svg')
		sources = {16: toolbar, 32: toolbar}
		logo = render(browser, tmp, 'logo.svg')
		for size in (16, 32, 48, 128):
			sources.get(size, logo).resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, 'icons', f'ext-icon-{size}.png'), optimize=True)
		logo.resize((300, 300), Image.LANCZOS).save(os.path.join(ROOT, 'store', 'logo-300x300.png'), optimize=True)
		dark = render(browser, tmp, 'toolbar-dark.svg')
		for size in (16, 32):
			dark.resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, 'icons', f'ext-icon-{size}-dark.png'), optimize=True)
	print('Rendered ext-icon-16/32/48/128.png, ext-icon-16/32-dark.png and store/logo-300x300.png')


if __name__ == '__main__':
	main()
