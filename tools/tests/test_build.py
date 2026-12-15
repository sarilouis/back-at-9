# Checks the store packages build.py makes: each browser's manifest, and that every file the manifest and the
# pages point to is in the package. Python 3 only, nothing to install.
#
#   python -m unittest discover -s tools/tests -p "test_*.py"

import json
import os
import re
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, ROOT)
import build  # noqa: E402


class BuildTest(unittest.TestCase):
	@classmethod
	def setUpClass(cls):
		# inside build/ (ignored by git): build.py prints paths relative to the repository, which fails across drives on Windows
		os.makedirs(build.OUT, exist_ok=True)
		cls.out = tempfile.mkdtemp(prefix='tests-', dir=build.OUT)
		build.OUT = cls.out
		cls.zips = {}
		for name, make in (('chrome', build.chrome_manifest), ('firefox', build.firefox_manifest)):
			build.package(name, make)
			path = os.path.join(cls.out, f'back-at-9-{build.VERSION}-{name}.zip')
			with zipfile.ZipFile(path) as z:
				cls.zips[name] = {n: z.read(n) for n in z.namelist() if not n.endswith('/')}

	@classmethod
	def tearDownClass(cls):
		shutil.rmtree(cls.out, ignore_errors=True)

	def assertPackaged(self, path, files, msg):
		# a plain message: assertIn would print the whole package
		if path not in files:
			self.fail(f'{msg}: {path} is not in the package')

	def manifest(self, name):
		return json.loads(self.zips[name]['manifest.json'])

	def test_version_is_semver(self):
		self.assertRegex(build.VERSION, r'^\d+\.\d+\.\d+$')

	def test_chrome_manifest(self):
		m = self.manifest('chrome')
		self.assertEqual(m['background'], {'service_worker': 'scripts/service-worker.js'})
		self.assertNotIn('browser_specific_settings', m)
		self.assertIn('offscreen', m['permissions'])
		self.assertEqual(m['version'], build.VERSION)

	def test_firefox_manifest(self):
		m = self.manifest('firefox')
		self.assertNotIn('service_worker', m['background'])
		self.assertEqual(m['background']['scripts'][-1], 'scripts/background.js')
		for p in ('favicon', 'offscreen'):
			self.assertNotIn(p, m['permissions'])
		# Firefox swaps in the lighter toolbar icon on dark themes itself
		self.assertEqual([i['size'] for i in m['action']['theme_icons']], [16, 32])
		for i in m['action']['theme_icons']:
			self.assertTrue(os.path.isfile(os.path.join(ROOT, i['light'])), i['light'])
		for k in ('offline_enabled', 'minimum_chrome_version'):
			self.assertNotIn(k, m)
		self.assertIn('gecko', m['browser_specific_settings'])

	def test_firefox_leaves_out_chrome_only_files(self):
		for f in build.CHROME_ONLY:
			self.assertPackaged(f, self.zips['chrome'], 'chrome')
			self.assertFalse(f in self.zips['firefox'], f'firefox: {f} is Chrome-only')

	def test_the_build_does_not_change_the_repository_manifest(self):
		with open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8') as f:
			self.assertEqual(json.load(f), build.MANIFEST)

	def test_no_stray_files(self):
		for name, files in self.zips.items():
			for f in files:
				self.assertTrue(f == 'manifest.json' or f == 'LICENSE' or f.split('/')[0] in build.FILES, f'{name}: {f}')
				self.assertNotIn(os.path.basename(f), build.SKIP, f'{name}: {f}')

	def test_manifest_files_are_packaged(self):
		for name in self.zips:
			m, files = self.manifest(name), self.zips[name]
			wanted = list(m['icons'].values()) + [m['action']['default_popup'], m['options_ui']['page']]
			wanted += m['background'].get('scripts', []) + [m['background'].get('service_worker')] * ('service_worker' in m['background'])
			for r in m.get('web_accessible_resources', []):
				wanted += r['resources']
			for f in wanted:
				self.assertPackaged(f, files, f'{name}: the manifest names it')

	def test_service_worker_imports_are_packaged(self):
		sw = self.zips['chrome']['scripts/service-worker.js'].decode('utf-8')
		for f in re.findall(r"'([\w.-]+\.js)'", sw):
			self.assertPackaged(f'scripts/{f}', self.zips['chrome'], 'service-worker.js imports it')

	def test_pages_and_styles_point_to_packaged_files(self):
		ref = re.compile(r'''(?:src|href)="([^"#:]+)"|url\((?!["']?data:)["']?([^)"']+)''')
		for name, files in self.zips.items():
			for path, data in files.items():
				if not path.endswith(('.html', '.css')):
					continue
				for a, b in ref.findall(data.decode('utf-8')):
					target = a or b
					if not target or target.startswith(('http', '//')):
						continue
					full = target.lstrip('/') if target.startswith('/') else os.path.normpath(os.path.join(os.path.dirname(path), target)).replace(os.sep, '/')
					if name == 'firefox' and path in build.CHROME_ONLY:
						continue
					self.assertPackaged(full, files, f'{name}: {path} points to {target}')

	def test_scripts_are_valid_utf8(self):
		for path, data in self.zips['chrome'].items():
			if path.endswith(('.js', '.html', '.css', '.json')):
				data.decode('utf-8')


if __name__ == '__main__':
	unittest.main()
