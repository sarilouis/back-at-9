// Background entry point for Chrome and Edge, which run it as a Manifest V3 service worker.
// Firefox and Safari load the same scripts as a background page instead (see background.scripts in manifest.json).
importScripts('dayjs.min.js', 'common.js', 'sync.js', 'background.js');
