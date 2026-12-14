async function initialize() {
	document.querySelector('.nap-room').addEventListener('keyup', e => { if (e.which === 13) openExtensionTab('/html/nap-room.html') })
	document.querySelector('.nap-room').addEventListener('click', _ => openExtensionTab('/html/nap-room.html'));
	showIconOnScroll();
	fillAbout()

	if (window.location.hash) {
		if (document.getElementById(window.location.hash.slice(1))) highlightSetting(window.location.hash.slice(1))
		window.location.hash = '';
		window.history.replaceState(null, null, window.location.pathname);
	}
	var options = await getOptions();
	options = upgradeSettings(options);

	try { updateFormValues(options) } catch (e) { }

	addListeners();
	await fetchHourFormat();

	// calculateStorage();
	// chrome.storage.onChanged.addListener(calculateStorage);


	if (getBrowser() === 'safari') sendMessage({ wakeUp: true });
}
function highlightSetting(name, condition) {
	var el = document.getElementById(name).closest('.input-container');
	if (condition !== undefined) return el.classList.toggle('highlight', condition)
	el.classList.add('highlight');
	setTimeout(_ => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 1000);
	document.getElementById(name).addEventListener('click', _ => el.classList.remove('highlight'), { once: true })
}

async function calculateStorage() {
	var available = ((chrome.storage.local.QUOTA_BYTES || 5242880) / 1000).toFixed(1);
	var used = (await getStorageSize() / 1000).toFixed(1);
	var sizeAndSuffix = num => num < 1000 ? num + 'KB' : (num / 1000).toFixed(2) + 'MB'
	document.querySelector('.storage-used').style.clipPath = `inset(0 ${99 - (used * 100 / available)}% 0 0)`;
	document.querySelector('.storage-text').innerText = `${sizeAndSuffix(used)} of ${sizeAndSuffix(available)} used.`
	document.querySelector('.storage-low').classList.toggle('hidden', used / available < .75 || used / available >= 1);
	document.querySelector('.storage-full').classList.toggle('hidden', used / available < 1);
	highlightSetting('storage', used / available >= 1)
}

function updateFormValues(storage) {
	['morning', 'evening'].forEach(o => {
		if (typeof storage[o] === 'number' || (typeof storage[o] === 'object' && storage[o].length !== 2)) storage[o] = [storage[o], 0];
		document.getElementById(`${o}_h`).value = storage[o][0];
		document.getElementById(`${o}_m`).value = storage[o][1];
	});
	['weekend', 'monday', 'week', 'month'].forEach(po => {
		document.querySelector(`#popup_${po}`).value = storage.popup && storage.popup[po] ? storage.popup[po] : (storage.timeOfDay || 'morning');
	});
	['history', 'theme', 'notifications', 'badge', 'closeDelay', 'hourFormat', 'weekStart', 'backup'].forEach(o => {
		if (storage[o] !== undefined && document.querySelector(`#${o} option[value="${storage[o]}"]`)) {
			document.getElementById(o).value = storage[o].toString()
			document.getElementById(o).setAttribute('data-orig-value', storage[o]);
		}
	});
	if (storage.contextMenu && storage.contextMenu.length) storage.contextMenu.forEach(o => document.getElementById(o).checked = true);
	resizeDropdowns();
}

function addListeners() {
	document.querySelectorAll('.settings-container select').forEach(s => s.addEventListener('change', save));
	document.querySelectorAll('#contextMenu input').forEach(c => c.addEventListener('change', save))

	document.querySelector('#shortcut .btn').addEventListener('click', toggleShortcuts);
	document.querySelector('#shortcut .btn').onkeyup = e => { if (e.which === 13) toggleShortcuts() }

	document.querySelector('#right-click .btn').addEventListener('click', toggleRightClickOptions);
	document.querySelector('#right-click .btn').onkeyup = e => { if (e.which === 13) toggleRightClickOptions() }

	document.addEventListener('visibilitychange', updateKeyBindings);

	document.querySelectorAll('a[data-highlight="history"]').forEach(a => a.addEventListener('click', e => highlightSetting('history')))

	document.getElementById('import').addEventListener('click', _ => document.getElementById('import_hidden').click());
	document.getElementById('import').onkeyup = e => { if (e.which === 13) document.getElementById('import_hidden').click() }
	document.getElementById('import_hidden').addEventListener('change', e => {
		if (e.target.files[0]) importFile(e.target.files[0]);
		// otherwise picking the same file again doesn't fire 'change'
		e.target.value = '';
	});

	document.getElementById('export').addEventListener('click', openExportDialog);
	document.getElementById('export').onkeyup = e => { if (e.which === 13) openExportDialog() }

	document.getElementById('paste-addresses').addEventListener('click', _ => openAddressesDialog());
	document.getElementById('paste-addresses').onkeyup = e => { if (e.which === 13) openAddressesDialog() }

	addDataDialogListeners();
	addDropListeners();
	chrome.storage.onChanged.addListener(changes => { if (changes.backups || changes.snoozedOptions) showBackupStatus() });
	showBackupStatus();

	document.getElementById('reset').addEventListener('click', _ => resetSettings());
	document.getElementById('reset').onkeyup = e => { if (e.which === 13) resetSettings() }

	document.querySelector('code').addEventListener('click', _ => {
		clipboard('about:addons')
		document.querySelector('body > .copied').classList.add('toast');
		setTimeout(_ => document.querySelector('body > .copied').classList.remove('toast'), 4000)
	});
}

async function save(e) {
	e.stopPropagation();
	// resizeDropdowns() also sends 'change' to every list after settings are filled in: only a real change asks for permission
	if (e && e.target.id === 'backup' && e.target.value !== (e.target.getAttribute('data-orig-value') || 'off')) {
		// Downloads is an optional permission, asked for only when backups are turned on. The request has to come
		// straight from the person's change, before anything else is awaited, or Firefox refuses it.
		if (e.target.value !== 'off') {
			var granted = false;
			try { granted = await chrome.permissions.request({permissions: ['downloads']}) } catch (err) {}
			if (!granted) return e.target.value = e.target.getAttribute('data-orig-value') || 'off';
		} else {
			try { await chrome.permissions.remove({permissions: ['downloads']}) } catch (err) {}
		}
	}
	if (e && e.target.id === 'history') {
		var tabs = await getSnoozedTabs();
		var count = tabs.filter(t => t.opened && dayjs().isAfter(dayjs(t.opened).add(e.target.value, 'd'))).length;
		if (count > 0 && !window.confirm(`Changing this setting will remove ${count} tab${count > 1 ? 's' : ''} from your Pillowtab history. Are you sure you want to continue with this change?`)) {
			return e.target.value = e.target.getAttribute('data-orig-value');
		}
	}

	var options = { popup: {} }
	document.querySelectorAll('select.direct').forEach(s => options[s.id] = isNaN(s.value) ? s.value : parseInt(s.value));
	document.querySelectorAll('select.popup').forEach(p => options.popup[p.id.replace('popup_', '')] = p.value);
	// handle morning evening time separately
	['morning', 'evening'].forEach(o => options[o] = [parseInt(document.getElementById(`${o}_h`).value), parseInt(document.getElementById(`${o}_m`).value)]);
	options.contextMenu = Array.from(document.querySelectorAll('#contextMenu input:checked')).map(c => c.id);
	await saveOptions(options);
	await setTheme();
	await fetchHourFormat();
	if (e && e.target.tagName.toLowerCase() === 'select') e.target.setAttribute('data-orig-value', e.target.value);
}

function toggleRightClickOptions(e) {

	var collapsed = document.getElementById('contextMenu');
	var s = collapsed.closest('.input-container');
	s.classList.toggle('show');
	collapsed.style.maxHeight = s.classList.contains('show') ? `calc(${collapsed.scrollHeight}px + 1em)` : '0px'
}

function toggleShortcuts(e) {
	var s = document.getElementById('shortcut').closest('.input-container');
	s.classList.toggle('show');
	s.querySelectorAll('.mini').forEach(el => {
		el.style.maxHeight = '0';
		el.style.visibility = 'hidden';
	});
	updateKeyBindings();

	var browserInfo = s.querySelector(`.${getBrowser()}-info`);
	browserInfo.querySelectorAll('a[data-href]').forEach(s => {
		s.onclick = e => chrome.tabs.create({ url: e.target.getAttribute('data-href'), active: true });
		s.onkeyUp = e => { if (e.which === 13) chrome.tabs.create({ url: e.target.getAttribute('data-href'), active: true }) }
	});
	if (s.classList.contains('show')) {
		browserInfo.style.maxHeight = browserInfo.scrollHeight + 'px';
		browserInfo.style.visibility = 'visible';
	}
	document.querySelector('.mini.shortcuts').style.visibility = 'visible';

}

async function updateKeyBindings() {
	var commands = await getKeyBindings();
	commands = commands.filter(c => c.shortcut && c.shortcut !== '');
	if (commands.length === 0) return document.querySelector('.shortcuts').style.maxHeight = '0px';
	var choices = await getChoices();

	var bindings = document.querySelector('.bindings');
	bindings.innerText = '';

	var splitShortcut = s => s.split(s.indexOf('+') > -1 ? '+' : '');

	commands.forEach(c => {
		var keys = wrapInDiv('', ...splitShortcut(c.shortcut).map(s => Object.assign(document.createElement('kbd'), { innerText: s })));
		if (choices[c.name]) bindings.append(wrapInDiv('flex', wrapInDiv({ innerText: choices[c.name].label }), keys));
		if (c.name === 'nap-room') bindings.append(wrapInDiv('flex', wrapInDiv({ innerText: 'Open Sleeping Tabs' }), keys));
		if (['_execute_action', '_execute_browser_action'].includes(c.name)) bindings.append(wrapInDiv('flex', wrapInDiv({ innerText: 'Open Popup' }), keys));
	});
	if (document.getElementById('shortcut').classList.contains('show')) {
		document.querySelector('.shortcuts').style.maxHeight = document.querySelector('.shortcuts').scrollHeight + 'px';
	}
}

async function resetSettings() {
	if (!confirm('Are you sure you want to reset all settings? \nYou can\'t undo this.')) return;
	await updateSettings(DEFAULT_OPTIONS);
}

async function updateSettings(options) {
	await saveOptions(options);
	updateFormValues(options);
	await setTheme();
}

/*	EXPORT, IMPORT AND BACKUPS	*/
var showToast = (which, text) => {
	var el = document.querySelector(`body > .${which}`);
	el.innerText = text;
	el.classList.add('toast');
	clearTimeout(el.timer);
	el.timer = setTimeout(_ => el.classList.remove('toast'), 5000);
}
var plural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;
var dateStamp = _ => dayjs().format('YYYY_MM_DD');

function downloadFile(text, type, filename) {
	var url = fileUrl(text, type);
	var a = Object.assign(document.createElement('a'), {href: url, download: filename, style: 'display:none'});
	document.body.append(a);
	a.click();
	a.remove();
	if (url.startsWith('blob:')) setTimeout(_ => URL.revokeObjectURL(url), 60000);
}

function addDataDialogListeners() {
	document.querySelectorAll('dialog .cancel').forEach(b => b.addEventListener('click', e => e.target.closest('dialog').close()));
	// a click on the dimmed area outside the dialog closes it
	document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => {
		if (e.target !== d) return;
		var r = d.getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
	}));

	['export-sleeping', 'export-history', 'export-settings', 'export-json', 'export-html'].forEach(id => document.getElementById(id).addEventListener('change', updateExportDialog));
	document.getElementById('export-go').addEventListener('click', doExport);

	document.getElementById('import-settings').addEventListener('change', updateImportSummary);
	document.getElementById('import-go').addEventListener('click', doImport);
	document.getElementById('import-dialog').addEventListener('close', _ => PENDING_IMPORT = null);

	document.getElementById('addresses-text').addEventListener('input', updateAddressesDialog);
	document.getElementById('addresses-when').addEventListener('change', updateAddressesDialog);
	document.getElementById('addresses-go').addEventListener('click', doSnoozeAddresses);
}

/*	EXPORT	*/
async function openExportDialog() {
	var tabs = await getSnoozedTabs();
	var d = document.getElementById('export-dialog');
	d.querySelector('label[for="export-sleeping"] .count').innerText = `(${sleeping(tabs).length})`;
	d.querySelector('label[for="export-history"] .count').innerText = `(${tabs.length - sleeping(tabs).length})`;
	updateExportDialog();
	d.showModal();
}
function updateExportDialog() {
	var html = document.getElementById('export-html').checked;
	// a readable list is for tabs only
	document.getElementById('export-settings').disabled = html;
	var any = ['export-sleeping', 'export-history'].some(id => document.getElementById(id).checked) || (!html && document.getElementById('export-settings').checked);
	document.getElementById('export-go').disabled = !any;
}
async function doExport() {
	var what = {
		sleeping: document.getElementById('export-sleeping').checked,
		history: document.getElementById('export-history').checked,
		settings: document.getElementById('export-settings').checked,
	}
	if (document.getElementById('export-html').checked) {
		var data = await buildExport(Object.assign(what, {settings: false}));
		downloadFile(buildReadableExport(data.tabs), 'text/html', `Pillowtab_tabs_${dateStamp()}.html`);
	} else {
		var data = await buildExport(what);
		downloadFile(JSON.stringify(data), 'application/json', `Pillowtab_export_${dateStamp()}.json`);
	}
	document.getElementById('export-dialog').close();
}

var escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
function buildReadableExport(tabs) {
	var format = `dddd, D MMMM YYYY [at] ${getHourFormat(true)}`;
	var link = t => isValid(t) ? `<a href="${escapeHtml(t.url)}">${escapeHtml(t.title || t.url)}</a>` : escapeHtml(t.title || t.url);
	var when = t => {
		if (t.opened) return `woke ${dayjs(t.opened).format(format)}`;
		var repeat = t.repeat ? ', repeats' : '';
		if (t.startUp || (t.repeat && t.repeat.type === 'startup')) return `wakes when ${getBrowserName()} starts${repeat}`;
		return `wakes ${dayjs(t.wakeUpTime).format(format)}${repeat}${t.paused ? ' (paused)' : ''}`;
	}
	var item = t => t.tabs
		? `<li>${escapeHtml(t.title)} <span class="when">· ${when(t)}</span><ul>${t.tabs.map(tab => `<li>${link(tab)}</li>`).join('')}</ul></li>`
		: `<li>${link(t)} <span class="when">· ${when(t)}</span></li>`;
	var section = (title, list) => list.length ? `<h2>${title} (${list.length})</h2><ul>${list.map(item).join('')}</ul>` : '';
	var asleep = sleeping(tabs).sort((a, b) => a.wakeUpTime - b.wakeUpTime);
	var history = tabs.filter(t => t.opened).sort((a, b) => b.opened - a.opened);
	return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Pillowtab tabs, ${dayjs().format('D MMMM YYYY')}</title>
<style>
body{font-family:system-ui,sans-serif;max-width:50em;margin:2em auto;padding:0 1em;line-height:1.5;color:#222}
h1{margin-bottom:0}h2{border-bottom:3px solid #f3b845;padding-bottom:.2em;margin-top:2em}
ul{padding-left:1.25em}li{margin:.3em 0}ul ul li{margin:.1em 0}.when{color:#777;font-size:.9em}a{color:#c71543}
@media (prefers-color-scheme:dark){body{background:#222;color:#eee}.when{color:#aaa}a{color:#f3b845}}
</style></head><body>
<h1>Pillowtab</h1><p class="when">Exported ${dayjs().format(format)}</p>
${section('Sleeping', asleep)}${section('History', history)}${!asleep.length && !history.length ? '<p>No tabs.</p>' : ''}
</body></html>`;
}

/*	IMPORT	*/
var PENDING_IMPORT = null;

async function importFile(file) {
	var text;
	try { text = await file.text() } catch (e) { return showToast('import-fail', `Pillowtab couldn't read ${file.name}.`) }
	var data;
	try { data = JSON.parse(text) } catch (e) {}
	if (data !== undefined) {
		var backup = readBackup(data);
		if (backup.error) return showToast('import-fail', `${file.name}: ${backup.error}`);
		return openImportDialog(backup, file.name);
	}
	// not a backup: look for addresses, in a list or a page of links
	var addresses = extractAddresses(text);
	if (addresses.length === 0) return showToast('import-fail', `${file.name} has no Pillowtab tabs or web addresses in it.`);
	openAddressesDialog(addresses.map(a => a.url).join('\n'), addresses);
}

// Pillowtab's exports, the {tabs, options} files from before 3.1, and Snoozz's oldest files: an array of tabs
function readBackup(data) {
	if (Array.isArray(data)) return {tabs: data};
	if (!data || typeof data !== 'object') return {error: "this isn't a Pillowtab export."};
	var hasTabs = Array.isArray(data.tabs), hasOptions = data.options && typeof data.options === 'object' && !Array.isArray(data.options);
	if (data.format !== EXPORT_FORMAT && !(hasTabs && hasOptions)) return {error: "this isn't a Pillowtab export."};
	if (data.version > EXPORT_VERSION) return {error: 'this file is from a newer version of Pillowtab. Update Pillowtab, then try again.'};
	if (!hasTabs && !hasOptions) return {error: 'the file is empty.'};
	return {tabs: hasTabs ? data.tabs : [], options: hasOptions ? data.options : undefined, app: data.app, exported: data.exported};
}

// A copy of an imported entry if it can be used here, or undefined.
// Tabs this browser can't open (a local file exported from Chrome, imported into Firefox) are left out.
function cleanEntry(t) {
	if (!verifyTab(t) || typeof t.id !== 'string' || isNaN(dayjs(t.wakeUpTime).valueOf()) || isNaN(dayjs(t.timeCreated).valueOf())) return;
	var entry = Object.assign({}, t, {title: String(t.title)});
	if (t.tabs) {
		if (!Array.isArray(t.tabs)) return;
		entry.tabs = t.tabs.filter(tab => tab && typeof tab.url === 'string' && isValid(tab)).map(tab => Object.assign({}, tab, {title: String(tab.title || getBetterUrl(tab.url))}));
		if (entry.tabs.length === 0) return;
		delete entry.url;
	} else if (typeof t.url !== 'string' || !isValid(t)) {
		return;
	}
	return entry;
}

// Sorts the file's entries against what's here already. An entry that exists here is replaced only if the one here is
// still sleeping and the imported one is newer: it has woken, or it was changed later.
async function planImport(backup, withSettings) {
	var current = await getSnoozedTabs();
	var here = new Map(current.map(t => [t.id, t]));
	var historyDays = (withSettings && backup.options && backup.options.history) || await getOptions('history') || DEFAULT_OPTIONS.history;
	var plan = {add: [], update: [], same: 0, invalid: 0, expired: 0, historyDays};

	// the same id twice in one file: the later one wins
	var entries = new Map();
	for (var t of backup.tabs) {
		var entry = cleanEntry(t);
		entry ? entries.set(entry.id, entry) : plan.invalid++;
	}
	for (var t of entries.values()) {
		var existing = here.get(t.id);
		var newer = existing && !existing.opened && (t.opened || (t.modifiedTime && !existing.modifiedTime) || (existing.modifiedTime && t.modifiedTime && dayjs(t.modifiedTime) > dayjs(existing.modifiedTime)));
		if (existing && !newer) { plan.same++; continue }
		// history older than the history setting would be cleared again straight away
		if (t.opened && dayjs().isAfter(dayjs(t.opened).add(historyDays, 'd'))) { plan.expired++; continue }
		(existing ? plan.update : plan.add).push(t);
	}
	var now = dayjs().valueOf();
	// repeating and "next startup" entries simply carry on from their next time; the rest is up to the person
	plan.overdue = plan.add.concat(plan.update).filter(t => !t.opened && !t.paused && !t.repeat && !t.startUp && t.wakeUpTime <= now);
	return plan;
}

async function openImportDialog(backup, fileName) {
	PENDING_IMPORT = {backup, fileName};
	var d = document.getElementById('import-dialog');
	d.querySelector('.file-name').innerText = fileName;
	var source = [];
	if (backup.exported && !isNaN(dayjs(backup.exported).valueOf())) source.push(`Exported ${dayjs(backup.exported).format('D MMMM YYYY')}`);
	if (backup.app) source.push(`Pillowtab ${backup.app}`);
	d.querySelector('.source').innerText = source.join(' · ');
	d.querySelector('.source').hidden = source.length === 0;
	d.querySelector('.settings-choice').hidden = !backup.options;
	document.getElementById('import-settings').checked = false;
	document.getElementById('overdue-hour').checked = true;
	await updateImportSummary();
	d.showModal();
}

async function updateImportSummary() {
	if (!PENDING_IMPORT) return;
	var withSettings = document.getElementById('import-settings').checked;
	var plan = PENDING_IMPORT.plan = await planImport(PENDING_IMPORT.backup, withSettings);
	var d = document.getElementById('import-dialog');
	var countKinds = list => {
		var asleep = list.filter(t => !t.opened).length, woke = list.length - asleep;
		return [asleep && plural(asleep, 'sleeping tab'), woke && plural(woke, 'tab', 'tabs') + ' for history'].filter(Boolean).join(' and ');
	}
	var lines = [];
	if (plan.add.length) lines.push(`${countKinds(plan.add)} to add`);
	if (plan.update.length) lines.push(`${plural(plan.update.length, 'tab')} newer than the copy here, to update`);
	if (plan.same) lines.push(`${plural(plan.same, 'tab')} already here`);
	if (plan.expired) {
		var keep = document.querySelector(`#history option[value="${plan.historyDays}"]`);
		lines.push(`${plural(plan.expired, 'history tab')} older than ${keep ? keep.innerText.toLowerCase() : plan.historyDays + ' days'}, which your history setting would remove, so ${plan.expired === 1 ? "it won't" : "they won't"} be added`);
	}
	if (plan.invalid) lines.push(`${plural(plan.invalid, 'entry', 'entries')} that can't be used in this browser, to skip`);
	if (!lines.length) lines.push('No tabs');
	var ul = d.querySelector('.summary');
	ul.innerText = '';
	lines.forEach(l => ul.append(Object.assign(document.createElement('li'), {innerText: l})));

	d.querySelector('.overdue').hidden = plan.overdue.length === 0;
	d.querySelector('.overdue-text').innerText = plan.overdue.length === 1
		? '1 sleeping tab should have woken up already.'
		: `${plan.overdue.length} sleeping tabs should have woken up already.`;
	document.getElementById('import-go').disabled = !plan.add.length && !plan.update.length && !withSettings;
}

async function doImport() {
	if (!PENDING_IMPORT || !PENDING_IMPORT.plan) return;
	var {backup, fileName, plan} = PENDING_IMPORT;
	var withSettings = document.getElementById('import-settings').checked && !!backup.options;
	var overdueChoice = document.querySelector('input[name="import-overdue"]:checked').value;
	document.getElementById('import-dialog').close();

	var now = dayjs(), entries = plan.add.concat(plan.update), overdueIds = plan.overdue.map(t => t.id), step = 0;
	for (var t of entries) {
		if (t.opened || t.paused || t.wakeUpTime > now.valueOf()) continue;
		if (t.repeat) t.wakeUpTime = await calculateNextSnoozeTime(t.repeat) || now.add(1, 'h').valueOf();
		else if (t.startUp) t.wakeUpTime = now.add(20, 'y').valueOf();
		else if (overdueIds.includes(t.id) && overdueChoice === 'hour') t.wakeUpTime = now.add(1, 'h').valueOf();
		else if (overdueIds.includes(t.id) && overdueChoice === 'spread') t.wakeUpTime = now.add(10 * ++step, 'm').valueOf();
	}
	try {
		if (withSettings) {
			// settings for this device (like backups) stay as they are
			var mine = await getOptions(DEVICE_SETTINGS);
			await updateSettings(Object.assign(upgradeSettings(Object.assign({}, DEFAULT_OPTIONS, backup.options)), mine));
		}
		if (entries.length) {
			var replaced = plan.update.map(t => t.id);
			var current = await getSnoozedTabs();
			await saveTabs(current.filter(t => !replaced.includes(t.id)).concat(entries));
		}
	} catch (e) {
		return showToast('import-fail', `Something went wrong importing ${fileName}. Nothing may have been imported.`);
	}
	var parts = [];
	if (plan.add.length) parts.push(`added ${plural(plan.add.length, 'tab')}`);
	if (plan.update.length) parts.push(`updated ${plan.update.length}`);
	if (withSettings) parts.push('replaced your settings');
	var text = parts.length ? parts.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'nothing new to import';
	showToast('import-success', `${fileName}: ${text.charAt(0).toUpperCase() + text.slice(1)}.`);
}

/*	A LIST OF ADDRESSES	*/
// Addresses from a page of links (a bookmarks export, Pillowtab's readable list) or from plain text, in order and without repeats.
// Returns [{url, title}] with the link's text as the title where there is one.
function extractAddresses(text) {
	var found = [];
	if (/<a\s[^>]*href=/i.test(text)) {
		var doc = new DOMParser().parseFromString(text, 'text/html');
		doc.querySelectorAll('a[href]').forEach(a => found.push({url: a.getAttribute('href').trim(), title: a.textContent.trim()}));
	} else {
		(text.match(/\b(?:https?|ftp|file):\/\/[^\s<>"'`]+/gi) || []).forEach(url => found.push({url: url.replace(/[.,;:!?)\]]+$/, '')}));
	}
	var seen = new Set();
	return found.filter(a => {
		if (!isValid(a) || seen.has(a.url)) return false;
		seen.add(a.url);
		return true;
	});
}

var ADDRESS_TITLES = new Map();
var WAKE_CHOICES = ['in-an-hour', 'today-evening', 'tom-morning', 'tom-evening', 'weekend', 'monday', 'week', 'month', 'startup'];

async function openAddressesDialog(text = '', addresses = []) {
	ADDRESS_TITLES = new Map(addresses.filter(a => a.title).map(a => [a.url, a.title]));
	var choices = await getChoices();
	var select = document.getElementById('addresses-when');
	var previous = select.value;
	select.innerText = '';
	WAKE_CHOICES.filter(c => choices[c] && !choices[c].disabled).forEach(c => select.append(Object.assign(document.createElement('option'), {value: c, innerText: choices[c].label.replace(/^\d+\.\s*/, '')})));
	if (previous && select.querySelector(`option[value="${previous}"]`)) select.value = previous;
	else if (select.querySelector('option[value="tom-morning"]')) select.value = 'tom-morning';
	document.getElementById('addresses-text').value = text;
	document.getElementById('addresses-together').checked = false;
	await updateAddressesDialog();
	document.getElementById('addresses-dialog').showModal();
	if (!text) document.getElementById('addresses-text').focus();
}

async function addressesWakeTime(choice) {
	if (choice === 'startup') return dayjs().add(20, 'y');
	if (['weekend', 'monday', 'week', 'month'].includes(choice)) return getTimeWithModifier(choice);
	return dayjs((await getChoices([choice])).time);
}

var addressesUpdate = 0;
async function updateAddressesDialog() {
	var mine = ++addressesUpdate;
	var addresses = extractAddresses(document.getElementById('addresses-text').value);
	var choice = document.getElementById('addresses-when').value;
	var when = choice === 'startup' ? `when ${getBrowserName()} next starts` : dayjs(await addressesWakeTime(choice)).format(`dddd, D MMMM [at] ${getHourFormat(true)}`);
	// a later update (more typing, another choice) has already started
	if (mine !== addressesUpdate) return;
	document.querySelector('#addresses-dialog .addresses-count').innerText = addresses.length
		? `${plural(addresses.length, 'address', 'addresses')}, waking ${when}.`
		: 'No web addresses yet.';
	document.querySelector('#addresses-dialog .together').hidden = addresses.length < 2;
	document.getElementById('addresses-go').disabled = addresses.length === 0;
}

async function doSnoozeAddresses() {
	var addresses = extractAddresses(document.getElementById('addresses-text').value);
	if (!addresses.length) return;
	var choice = document.getElementById('addresses-when').value;
	var wakeUpTime = (await addressesWakeTime(choice)).valueOf();
	var now = dayjs().valueOf();
	var tabs = addresses.map(a => ({url: a.url, title: a.title || ADDRESS_TITLES.get(a.url) || getBetterUrl(a.url)}));
	var base = Object.assign({wakeUpTime, timeCreated: now}, choice === 'startup' ? {startUp: true} : {});
	var entries = document.getElementById('addresses-together').checked && tabs.length > 1
		? [Object.assign({id: getRandomId(), title: `${getTabCountLabel(tabs)} from ${getSiteCountLabel(tabs)}`, tabs}, base)]
		: tabs.map(t => Object.assign({id: getRandomId()}, t, base));
	await saveTabs((await getSnoozedTabs()).concat(entries));
	document.getElementById('addresses-dialog').close();
	showToast('import-success', `Snoozed ${plural(tabs.length, 'address', 'addresses')}${entries.length === 1 && tabs.length > 1 ? ' as one window' : ''}.`);
}

/*	DRAG AND DROP	*/
function addDropListeners() {
	var hasFile = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
	var depth = 0;
	var show = on => document.body.classList.toggle('dropping', on);
	document.addEventListener('dragenter', e => { if (hasFile(e)) { depth++; show(true) } });
	document.addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; show(false) } });
	document.addEventListener('dragover', e => { if (hasFile(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } });
	document.addEventListener('drop', e => {
		if (!hasFile(e)) return;
		e.preventDefault();
		depth = 0;
		show(false);
		if (document.querySelector('dialog[open]')) return;
		if (e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]);
	});
}

/*	AUTOMATIC BACKUPS	*/
async function showBackupStatus() {
	var el = document.getElementById('backup-status');
	var state = await getBackupState();
	el.innerText = '';
	if (state.last) el.append(`Last backup: ${dayjs(state.last).format(`D MMMM YYYY [at] ${getHourFormat(true)}`)}. `);
	if (!await hasDownloadsPermission()) return;
	var now = Object.assign(document.createElement('a'), {tabIndex: 0, innerText: 'Back up now'});
	var backUp = async _ => {
		var done = await runBackup(true);
		showToast(done ? 'import-success' : 'import-fail', done ? 'Saved a backup to Downloads/Pillowtab backups.' : "Pillowtab couldn't save a backup.");
	}
	now.onclick = backUp;
	now.onkeyup = e => { if (e.key === 'Enter') backUp() };
	el.append(now);
}

function fillAbout() {
	document.getElementById('version').innerText = `Pillowtab v${chrome.runtime.getManifest().version}`;
}

window.onload = initialize