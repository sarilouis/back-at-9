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
	await setUpSnoozeOptions();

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
	['history', 'theme', 'notifications', 'badge', 'closeDelay', 'hourFormat', 'weekStart'].forEach(o => {
		if (storage[o] !== undefined && document.querySelector(`#${o} option[value="${storage[o]}"]`)) {
			document.getElementById(o).value = storage[o].toString()
			document.getElementById(o).setAttribute('data-orig-value', storage[o]);
		}
	});
	document.querySelectorAll('#contextMenu input').forEach(c => c.checked = !!(storage.contextMenu && storage.contextMenu.includes(c.id)));
	resizeDropdowns();
}

function addListeners() {
	document.querySelectorAll('select').forEach(s => s.addEventListener('change', save));
	document.querySelectorAll('#contextMenu input').forEach(c => c.addEventListener('change', save))

	document.querySelector('#shortcut .btn').addEventListener('click', toggleShortcuts);
	document.querySelector('#shortcut .btn').onkeyup = e => { if (e.which === 13) toggleShortcuts() }

	document.querySelector('#right-click .btn').addEventListener('click', toggleRightClickOptions);
	document.querySelector('#right-click .btn').onkeyup = e => { if (e.which === 13) toggleRightClickOptions() }

	document.addEventListener('visibilitychange', updateKeyBindings);

	document.querySelectorAll('a[data-highlight="history"]').forEach(a => a.addEventListener('click', e => highlightSetting('history')))

	document.getElementById('import').addEventListener('click', _ => document.getElementById('import_hidden').click());
	document.getElementById('import').onkeyup = e => { if (e.which === 13) document.getElementById('import_hidden').click() }
	document.getElementById('import_hidden').addEventListener('change', importData);

	document.getElementById('export').addEventListener('click', exportData);
	document.getElementById('export').onkeyup = e => { if (e.which === 13) exportData() }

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
	// keep the settings this page doesn't show (snooze options, collapsed nap room groups)
	await saveOptions(Object.assign(await getOptions(), options));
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
		if (c.name.startsWith('custom-')) {
			var custom = Object.values(choices).filter(o => o.custom)[parseInt(c.name.replace('custom-', '')) - 1];
			bindings.append(wrapInDiv('flex', wrapInDiv({ innerText: `Custom option ${c.name.replace('custom-', '')}${custom ? ': ' + custom.name : ' (none yet)'}` }), keys));
		}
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
	await renderSnoozeOptions();
	updateFormValues(options);
	await setTheme();
}

async function exportData() {
	var tabs = await getSnoozedTabs();
	var options = await getOptions();
	var exportData = { "tabs": tabs, "options": options };
	var now = dayjs();
	var element = document.createElement('a');
	element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData)));
	element.setAttribute('download', `Pillowtab_export_${now.format('YYYY')}_${now.format('MM')}_${now.format('DD')}.txt`);
	element.style.display = 'none';
	document.body.appendChild(element);
	element.click();
	document.body.removeChild(element);
}

async function importData(e) {
	try {
		var text = await e.target.files[0].text();
		var importData = JSON.parse(text);
		if (!importData) throw false;
		// older Snoozz versions exported only the array of tabs, without settings
		var tabsArray = Array.isArray(importData) ? importData : importData.tabs;
		var options = Array.isArray(importData) ? undefined : importData.options;
		if (!Array.isArray(tabsArray) || (!options && !Array.isArray(importData))) throw false;

		if (tabsArray.length > 0) {
			var allTabs = await getSnoozedTabs();
			var existing_ids = allTabs.map(at => at.id), needs_update = [];

			// remove tabs that already exist in the system, or are more recently updated
			tabsArray = tabsArray.filter(t => {
				if (!verifyTab(t)) return false;
				if (!existing_ids.includes(t.id)) return true;
				var existing = allTabs.find(at => at.id === t.id);
				if (!existing.opened && (t.opened || (t.modifiedTime && !existing.modifiedTime) || (existing.modifiedTime && t.modifiedTime && dayjs(t.modifiedTime) > dayjs(existing.modifiedTime)))) {
					needs_update.push(existing.id);
					return true;
				}
				return false;
			});

			await saveTabs(allTabs.filter(at => !needs_update.includes(at.id)).concat(tabsArray));
		}
		// fill in settings the exported version didn't have, and convert old formats
		if (options) await updateSettings(upgradeSettings(Object.assign({}, DEFAULT_OPTIONS, options)));

		var count = tabsArray.length;
		document.querySelector('body > .import-success').innerText = `${options ? 'Settings and ' : ''}${count} tab${count === 1 ? ' was' : 's were'} imported from ${e.target.files[0].name}`;
		document.querySelector('body > .import-success').classList.add('toast');
		setTimeout(_ => document.querySelector('body > .import-success').classList.remove('toast'), 4000)
	} catch {
		document.querySelector('body > .import-fail').classList.add('toast');
		setTimeout(_ => document.querySelector('body > .import-fail').classList.remove('toast'), 4000)
	}
	// otherwise picking the same file again doesn't fire 'change'
	e.target.value = '';
}

function fillAbout() {
	document.getElementById('version').innerText = `Pillowtab v${chrome.runtime.getManifest().version}`;
}

window.onload = initialize

/*	SNOOZE OPTIONS 	*/
// Reorder and hide the popup's options, and add custom ones (see getChoices and getSnoozeOptionList in common.js)
var OPTION_EDITING = null;
var getSavedOptionList = async _ => getSnoozeOptionList(await getOptions('snoozeOptions'));

async function setUpSnoozeOptions() {
	var section = document.getElementById('snooze-options');
	var toggle = _ => section.classList.toggle('show');
	section.querySelector('.btn').addEventListener('click', toggle);
	section.querySelector('.btn').onkeyup = e => { if (e.which === 13) toggle() };
	section.querySelector('.option-reset').addEventListener('click', async e => {
		e.preventDefault();
		var custom = (await getSavedOptionList()).filter(o => o.custom).length;
		if (!confirm(`Show the original ten options in their original order?${custom ? `\nYour ${custom} custom option${custom > 1 ? 's' : ''} will be deleted.` : ''}`)) return;
		resetOptionForm();
		await saveSnoozeOptions(null);
	});
	buildOptionForm();
	await renderSnoozeOptions();
}

async function saveSnoozeOptions(list) {
	var options = await getOptions();
	if (list) options.snoozeOptions = list;
	else delete options.snoozeOptions;
	// right-click choices of options that no longer exist go too
	var ids = getSnoozeOptionList(options.snoozeOptions).map(o => o.id);
	if (options.contextMenu) options.contextMenu = options.contextMenu.filter(id => ids.includes(id));
	await saveOptions(options);
	await renderSnoozeOptions();
}

function showOptionMessage(text) {
	var el = document.querySelector('#snooze-options .option-error');
	el.innerText = text || '';
}

function describeOption(o) {
	if (!o.custom) return 'Built-in';
	var c = o.custom;
	if (c.kind === 'delay') return `Delay: ${getDelayText(c)}`;
	var day = dayjs().day(c.weekday).format('dddd');
	if (c.time === 'morning' || c.time === 'evening') return `Day and time: ${day}, at the ${c.time} time`;
	return `Day and time: ${day}, ${dayjs().hour(c.time[0]).minute(c.time[1]).format(getHourFormat(true))}`;
}

async function renderSnoozeOptions() {
	if (!document.getElementById('snooze-options')) return;
	var list = await getSavedOptionList(), choices = await getChoices();
	var shownCount = list.filter(o => !o.hidden).length;
	var button = (text, label, onclick, disabled) => {
		var b = Object.assign(document.createElement('button'), {innerText: text, title: label, disabled: !!disabled});
		b.setAttribute('aria-label', label);
		b.onclick = onclick;
		return b;
	};
	document.querySelector('#snooze-options .option-list').replaceChildren(...list.map((o, i) => {
		var c = choices[o.id];
		var name = wrapInDiv({className: 'option-name', innerText: c.name});
		if (o.custom) name.append(Object.assign(document.createElement('span'), {className: 'tag', innerText: 'custom'}));
		name.append(Object.assign(document.createElement('small'), {innerText: o.hidden ? 'Hidden' : describeOption(o)}));
		var move = async step => {
			var l = [...list];
			[l[i], l[i + step]] = [l[i + step], l[i]];
			await saveSnoozeOptions(l);
		};
		var actions = wrapInDiv('option-actions',
			button('↑', `Move ${c.name} up`, _ => move(-1), i === 0),
			button('↓', `Move ${c.name} down`, _ => move(1), i === list.length - 1),
			button(o.hidden ? 'show' : 'hide', `${o.hidden ? 'Show' : 'Hide'} ${c.name}`, async _ => {
				if (o.hidden && shownCount >= MAX_SHOWN_CHOICES) return showOptionMessage('The popup has room for ten options. Hide one first.');
				showOptionMessage();
				await saveSnoozeOptions(list.map(x => x.id !== o.id ? x : (o.hidden ? (({hidden, ...rest}) => rest)(x) : Object.assign({}, x, {hidden: true}))));
			}));
		if (o.custom) actions.append(
			button('edit', `Edit ${c.name}`, _ => editCustomOption(o)),
			button('delete', `Delete ${c.name}`, async _ => {
				if (!confirm(`Delete the option "${c.name}"?`)) return;
				if (OPTION_EDITING === o.id) resetOptionForm();
				await saveSnoozeOptions(list.filter(x => x.id !== o.id));
			}));
		return wrapInDiv({className: `option-row${o.hidden ? ' is-hidden' : ''}`}, wrapInDiv({className: 'option-key', innerText: c.hidden ? '–' : c.key}), name, actions);
	}));
	document.querySelector('#snooze-options .option-count').innerText = `${Math.min(shownCount, MAX_SHOWN_CHOICES)} of ${MAX_SHOWN_CHOICES} number keys used.`;
	await renderCustomMenuChoices(list, choices);
	updateKeyBindings();
}

// custom options can be added to the right-click menu like the built-in ones
async function renderCustomMenuChoices(list, choices) {
	var menu = document.getElementById('contextMenu'), selected = await getOptions('contextMenu') || [];
	menu.querySelectorAll('.custom-menu-choice').forEach(d => d.remove());
	list.filter(o => o.custom).forEach(o => {
		var input = Object.assign(document.createElement('input'), {type: 'checkbox', id: o.id, checked: selected.includes(o.id)});
		input.addEventListener('change', save);
		var label = document.createElement('label');
		label.htmlFor = o.id;
		label.append(Object.assign(document.createElement('span'), {innerText: choices[o.id].name}));
		menu.append(wrapInDiv('custom-menu-choice', input, label));
	});
	if (document.getElementById('right-click').classList.contains('show')) menu.style.maxHeight = `calc(${menu.scrollHeight}px + 1em)`;
}

function buildOptionForm() {
	var form = document.querySelector('#snooze-options .option-form');
	var weekdays = [...Array(7).keys()].map(d => `<option value="${d}">${dayjs().day(d).format('dddd')}</option>`).join('');
	var units = DELAY_UNITS.map(u => `<option value="${u}"${u === 'hour' ? ' selected' : ''}>${u}s</option>`).join('');
	form.innerHTML = `
		<div><strong class="option-form-title">Add an option</strong></div>
		<div>
			<select class="option-kind" aria-label="Kind of option"><option value="delay">Delay</option><option value="day">Day and time</option></select>
			<span class="for-delay">in <input type="number" class="option-amount" min="1" max="999" value="3" aria-label="How many"> <select class="option-unit" aria-label="Unit">${units}</select></span>
			<span class="for-day"><select class="option-weekday" aria-label="Day">${weekdays}</select> at <select class="option-time" aria-label="Time"><option value="morning">the morning time</option><option value="evening">the evening time</option><option value="set">a set time</option></select> <input type="time" class="option-clock" value="14:00" aria-label="Set time"></span>
		</div>
		<div>
			<label>Label <input type="text" class="option-label" maxlength="40"></label>
			<button class="option-save">Add</button>
			<button class="option-cancel">Cancel</button>
		</div>
		<div class="option-error" role="status"></div>`;
	form.querySelector('.option-weekday').value = '5';
	form.querySelectorAll('select, input').forEach(el => el.addEventListener('input', updateOptionForm));
	form.querySelector('.option-save').addEventListener('click', saveCustomOption);
	form.querySelector('.option-cancel').addEventListener('click', resetOptionForm);
	resetOptionForm();
}

// the custom option the form describes, or a message saying what's wrong
async function readOptionForm() {
	var form = document.querySelector('#snooze-options .option-form');
	var kind = form.querySelector('.option-kind').value;
	if (kind === 'delay') {
		var amount = Number(form.querySelector('.option-amount').value);
		if (!Number.isInteger(amount) || amount < 1 || amount > 999) return {error: 'Enter a whole number from 1 to 999.'};
		return {custom: {kind, amount, unit: form.querySelector('.option-unit').value}};
	}
	var time = form.querySelector('.option-time').value;
	if (time === 'set') {
		var [h, m] = (form.querySelector('.option-clock').value || '').split(':').map(Number);
		if (!Number.isInteger(h) || !Number.isInteger(m)) return {error: 'Enter a time.'};
		time = [h, m];
	}
	return {custom: {kind, weekday: parseInt(form.querySelector('.option-weekday').value), time}};
}

async function updateOptionForm(e) {
	var form = document.querySelector('#snooze-options .option-form');
	// editing the form clears an old message (before the await below, so it can't clear a newer one)
	if (e) showOptionMessage();
	var kind = form.querySelector('.option-kind').value;
	form.querySelector('.for-delay').hidden = kind !== 'delay';
	form.querySelector('.for-day').hidden = kind !== 'day';
	form.querySelector('.option-clock').hidden = form.querySelector('.option-time').value !== 'set';
	// the label it gets if you leave the box empty
	var read = await readOptionForm();
	var config = upgradeSettings(Object.assign({}, DEFAULT_OPTIONS, await getOptions(['morning', 'evening'])));
	form.querySelector('.option-label').placeholder = read.custom ? getCustomOptionLabel(read.custom, config) : '';
}

function resetOptionForm() {
	var form = document.querySelector('#snooze-options .option-form');
	OPTION_EDITING = null;
	form.querySelector('.option-form-title').innerText = 'Add an option';
	form.querySelector('.option-save').innerText = 'Add';
	form.querySelector('.option-cancel').hidden = true;
	form.querySelector('.option-label').value = '';
	showOptionMessage();
	updateOptionForm();
}

function editCustomOption(o) {
	var form = document.querySelector('#snooze-options .option-form'), c = o.custom;
	OPTION_EDITING = o.id;
	form.querySelector('.option-form-title').innerText = 'Edit option';
	form.querySelector('.option-save').innerText = 'Save changes';
	form.querySelector('.option-cancel').hidden = false;
	form.querySelector('.option-kind').value = c.kind;
	if (c.kind === 'delay') {
		form.querySelector('.option-amount').value = c.amount;
		form.querySelector('.option-unit').value = c.unit;
	} else {
		form.querySelector('.option-weekday').value = String(c.weekday);
		form.querySelector('.option-time').value = Array.isArray(c.time) ? 'set' : c.time;
		if (Array.isArray(c.time)) form.querySelector('.option-clock').value = `${String(c.time[0]).padStart(2, '0')}:${String(c.time[1]).padStart(2, '0')}`;
	}
	form.querySelector('.option-label').value = o.label || '';
	updateOptionForm();
	form.scrollIntoView({behavior: 'smooth', block: 'center'});
}

async function saveCustomOption() {
	var read = await readOptionForm();
	if (read.error) return showOptionMessage(read.error);
	var label = document.querySelector('#snooze-options .option-label').value.trim();
	var list = await getSavedOptionList();
	if (OPTION_EDITING) {
		list = list.map(o => o.id !== OPTION_EDITING ? o : Object.assign({id: o.id, custom: read.custom}, label ? {label} : {}, o.hidden ? {hidden: true} : {}));
	} else {
		if (list.filter(o => !o.hidden).length >= MAX_SHOWN_CHOICES) return showOptionMessage('The popup has room for ten options. Hide one, then add this.');
		var option = Object.assign({id: `custom-${getRandomId()}`, custom: read.custom}, label ? {label} : {});
		// new options go after the last one shown, before the hidden ones
		var lastShown = list.map(o => !o.hidden).lastIndexOf(true);
		list.splice(lastShown + 1, 0, option);
	}
	resetOptionForm();
	await saveSnoozeOptions(list);
}

