# Build the store packages.
#
# Usage: python build.py
#
# Creates, in build/:
#   back-at-9-<version>-chrome.zip   for the Chrome Web Store and Microsoft Edge Add-ons
#   back-at-9-<version>-firefox.zip  for addons.mozilla.org
#
# The code is packaged as it is in the repository, without minifying, so store reviewers
# can read it and Firefox doesn't need a separate source upload. Needs only Python 3.

import copy
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'build')
FILES = ['_locales', 'fonts', 'html', 'icons', 'scripts', 'sounds', 'styles', 'LICENSE']
SKIP = {'.DS_Store', 'Thumbs.db'}

with open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8') as f:
	MANIFEST = json.load(f)
VERSION = MANIFEST['version']

# Files only Chrome and Edge use
CHROME_ONLY = ['scripts/service-worker.js', 'scripts/offscreen.js', 'html/offscreen.html']


def chrome_manifest():
	m = copy.deepcopy(MANIFEST)
	m['background'] = {'service_worker': m['background']['service_worker']}
	m.pop('browser_specific_settings', None)
	return m, []


def firefox_manifest():
	m = copy.deepcopy(MANIFEST)
	m['background'] = {'scripts': m['background']['scripts']}
	m['permissions'] = [p for p in m['permissions'] if p not in ('favicon', 'offscreen')]
	m.pop('offline_enabled', None)
	m.pop('minimum_chrome_version', None)
	# the lighter toolbar icon on dark themes ("light" is the icon for dark themes); Chrome and Edge set it from code instead
	m['action']['theme_icons'] = [{'light': f'icons/ext-icon-{s}-dark.png', 'dark': f'icons/ext-icon-{s}.png', 'size': s} for s in (16, 32)]
	return m, CHROME_ONLY


def package(name, make_manifest):
	manifest, exclude = make_manifest()
	path = os.path.join(OUT, f'back-at-9-{VERSION}-{name}.zip')
	with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
		z.writestr('manifest.json', json.dumps(manifest, indent='\t', ensure_ascii=False))
		for item in FILES:
			full = os.path.join(ROOT, item)
			if os.path.isfile(full):
				z.write(full, item)
				continue
			for folder, _, files in os.walk(full):
				for file in sorted(files):
					rel = os.path.relpath(os.path.join(folder, file), ROOT).replace(os.sep, '/')
					if file in SKIP or rel in exclude:
						continue
					z.write(os.path.join(folder, file), rel)
	print(f'Created {os.path.relpath(path, ROOT)}')


if __name__ == '__main__':
	print(f'Building Back at 9 v{VERSION}')
	os.makedirs(OUT, exist_ok=True)
	package('chrome', chrome_manifest)
	package('firefox', firefox_manifest)
