"""Render icons/logo.svg to the PNG toolbar icons (icons/ext-icon-*.png).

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


def main():
	browser = find_browser()
	logo = os.path.abspath(os.path.join(ROOT, 'icons', 'logo.svg'))
	with tempfile.TemporaryDirectory() as tmp:
		page = os.path.join(tmp, 'logo.html')
		with open(page, 'w') as f:
			f.write(f"<html><body style='margin:0'><img src='file:///{logo.replace(os.sep, '/')}' width=512 height=512></body></html>")
		shot = os.path.join(tmp, 'logo.png')
		subprocess.run([browser, '--headless=new', '--disable-gpu', f'--user-data-dir={os.path.join(tmp, "profile")}',
						'--hide-scrollbars', '--default-background-color=00000000', '--window-size=512,512',
						f'--screenshot={shot}', 'file:///' + page.replace(os.sep, '/')], check=True)
		# Edge on Windows can return before the screenshot is written
		for _ in range(100):
			if os.path.isfile(shot) and os.path.getsize(shot):
				break
			time.sleep(0.2)
		time.sleep(0.5)
		big = Image.open(shot).convert('RGBA').crop((0, 0, 512, 512))
		for size in (16, 32, 48, 128):
			big.resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, 'icons', f'ext-icon-{size}.png'), optimize=True)
	print('Rendered ext-icon-16/32/48/128.png')


if __name__ == '__main__':
	main()
