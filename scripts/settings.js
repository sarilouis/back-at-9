async function initialize() {
	document.querySelector('.nap-room').addEventListener('click', _ => openExtensionTab('/html/nap-room.html'));
	fillAbout();
	showBrowserNotes();
	setUpNav();

	var options = await getOptions();
	options = upgradeSettings(options);

	await fetchHourFormat();
	try { updateFormValues(options) } catch (e) { }

	addListeners();
	setUpDay();
	await setUpSnoozeOptions();
	await updateMenuTimes();

	if (window.location.hash) {
		var target = window.location.hash.slice(1);
		if (document.getElementById(target)) highlightSetting(target);
		window.history.replaceState(null, null, window.location.pathname);
	}

	// calculateStorage();
	// chrome.storage.onChanged.addListener(calculateStorage);

	if (getBrowser() === 'safari') sendMessage({ wakeUp: true });
}

// draw attention to one setting (from a link like settings.html#history)
function highlightSetting(name, condition) {
	var el = document.getElementById(name).closest('.f, section');
	if (condition !== undefined) return el.classList.toggle('highlight', condition);
	el.classList.add('highlight');
	setTimeout(_ => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
	var clear = _ => el.classList.remove('highlight');
	document.getElementById(name).addEventListener('change', clear, { once: true });
	setTimeout(clear, 6000);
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
	syncSegments();
	renderDay();
}

/*	SEGMENTED CONTROLS: buttons that set a hidden <select class="direct">, which stays the value that's saved 	*/
function syncSegments() {
	document.querySelectorAll('.seg[data-for]').forEach(seg => {
		var value = document.getElementById(seg.dataset.for).value;
		seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.value === value));
	});
}
function setUpSegments() {
	document.querySelectorAll('.seg[data-for]').forEach(seg => seg.querySelectorAll('button').forEach(b => b.addEventListener('click', _ => {
		var select = document.getElementById(seg.dataset.for);
		if (select.value === b.dataset.value) return;
		select.value = b.dataset.value;
		select.dispatchEvent(new Event('change'));
	})));
}

function addListeners() {
	document.querySelectorAll('select').forEach(s => s.addEventListener('change', save));
	document.querySelectorAll('#contextMenu input').forEach(c => c.addEventListener('change', save));
	setUpSegments();

	document.addEventListener('visibilitychange', updateKeyBindings);

	document.querySelectorAll('a[data-highlight="history"]').forEach(a => a.addEventListener('click', e => highlightSetting('history')))

	document.getElementById('import').addEventListener('click', _ => document.getElementById('import_hidden').click());
	document.getElementById('import_hidden').addEventListener('change', importData);
	document.getElementById('export').addEventListener('click', exportData);
	document.getElementById('reset').addEventListener('click', _ => resetSettings());
	document.getElementById('play-chime').addEventListener('click', _ => playSound('sounds/chime.mp3'));

	var code = document.querySelector('#shortcut code');
	var copy = _ => {
		clipboard('about:addons');
		showToast('.copied');
	};
	code.addEventListener('click', copy);
	code.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); copy() } });

	document.querySelectorAll('#shortcut a[data-href]').forEach(a => a.addEventListener('click', e => {
		e.preventDefault();
		chrome.tabs.create({ url: a.getAttribute('data-href'), active: true });
	}));
}

function showToast(selector, text) {
	var el = document.querySelector(`.toast-zone ${selector}`);
	if (text) el.innerText = text;
	el.classList.add('toast');
	clearTimeout(el.timer);
	el.timer = setTimeout(_ => el.classList.remove('toast'), 4000);
}

async function save(e) {
	if (e && e.stopPropagation) e.stopPropagation();
	if (e && e.target.id === 'history') {
		var tabs = await getSnoozedTabs();
		var count = tabs.filter(t => t.opened && dayjs().isAfter(dayjs(t.opened).add(e.target.value, 'd'))).length;
		if (count > 0 && !window.confirm(`This removes ${count} tab${count > 1 ? 's' : ''} from your Back at 9 history now. Change it anyway?`)) {
			return e.target.value = e.target.getAttribute('data-orig-value');
		}
	}

	var options = { popup: {} }
	document.querySelectorAll('select.direct').forEach(s => options[s.id] = isNaN(s.value) ? s.value : parseInt(s.value));
	document.querySelectorAll('select.popup').forEach(p => options.popup[p.id.replace('popup_', '')] = p.value);
	// handle morning evening time separately
	['morning', 'evening'].forEach(o => options[o] = [parseInt(document.getElementById(`${o}_h`).value), parseInt(document.getElementById(`${o}_m`).value)]);
	options.contextMenu = Array.from(document.querySelectorAll('#contextMenu input:checked')).map(c => c.id);
	// keep the settings this page doesn't show (snooze options, collapsed groups in Snoozed tabs)
	await saveOptions(Object.assign(await getOptions(), options));
	await setTheme();
	await fetchHourFormat();
	if (e && e.target.tagName.toLowerCase() === 'select') e.target.setAttribute('data-orig-value', e.target.value);
	syncSegments();
	renderDay();
	await updateMenuTimes();
	// the custom option descriptions show times in the 12- or 24-hour format
	if (e && ['hourFormat', 'morning_h', 'morning_m', 'evening_h', 'evening_m'].includes(e.target.id)) {
		await renderSnoozeOptions();
		updateOptionForm();
	}
}

/*	YOUR DAY: a 24-hour ruler with the morning and evening times on it. The selects stay the real inputs. 	*/
var DAY_MINUTES = 24 * 60;
var clockText = (h, m) => dayjs().hour(h).minute(m).format(HOUR_FORMAT === 24 ? 'HH:mm' : 'h:mm a');
var clockHtml = (h, m) => {
	var t = clockText(h, m);
	return HOUR_FORMAT === 24 ? t : t.replace(/ (am|pm)$/, '<i>$1</i>');
};
function readTime(which) {
	return [parseInt(document.getElementById(`${which}_h`).value), parseInt(document.getElementById(`${which}_m`).value)];
}
function renderDay() {
	var day = document.querySelector('.day');
	if (!day) return;
	var pct = ([h, m]) => ((h * 60 + m) / DAY_MINUTES * 100) + '%';
	var morning = readTime('morning'), evening = readTime('evening');
	day.querySelector('.day-hours').innerHTML = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => {
		var label = HOUR_FORMAT === 24 ? String(h).padStart(2, '0') : (h % 12 || 12) + (h < 12 || h === 24 ? 'am' : 'pm');
		return `<span class="h" style="left:${pct([h, 0])}">${label}</span>`;
	}).join('');
	[['morning', morning], ['evening', evening]].forEach(([which, time]) => {
		var handle = day.querySelector(`.day-handle[data-which="${which}"]`);
		handle.style.left = pct(time);
		handle.querySelector('.tm').innerHTML = clockHtml(...time);
	});
	var span = day.querySelector('.day-span');
	span.style.left = pct(morning);
	span.style.width = `calc(${pct(evening)} - ${pct(morning)})`;

	// hour menus follow the 12- or 24-hour setting
	document.querySelectorAll('#morning_h option, #evening_h option').forEach(o => {
		var h = parseInt(o.value);
		o.textContent = HOUR_FORMAT === 24 ? String(h).padStart(2, '0') : String(h % 12 || 12);
	});
	document.querySelectorAll('.am-pm-label').forEach(l => l.hidden = HOUR_FORMAT === 24);

	var label = getEveningLabel(evening[0]);
	document.querySelector('.evening-hint').innerText = `At ${clockText(...evening)} the popup calls it “${label.charAt(0) + label.slice(1).toLowerCase()}”. Before ${clockText(17, 0)} it says “afternoon”, from ${clockText(20, 0)} “tonight”.`;
}
function setUpDay() {
	var day = document.querySelector('.day');
	day.querySelectorAll('.day-handle').forEach(handle => {
		var which = handle.dataset.which;
		// morning stays before noon and evening after it, as the menus allow
		var [min, max] = which === 'morning' ? [0, 11 * 60 + 55] : [12 * 60, 23 * 60 + 55];
		var moved = false;
		var moveTo = e => {
			var box = day.getBoundingClientRect();
			var minutes = Math.round(((e.clientX - box.left) / box.width * DAY_MINUTES) / 5) * 5;
			minutes = Math.min(max, Math.max(min, minutes));
			var h = Math.floor(minutes / 60), m = minutes % 60;
			if (readTime(which).join() === [h, m].join()) return;
			document.getElementById(`${which}_h`).value = h;
			document.getElementById(`${which}_m`).value = m;
			moved = true;
			renderDay();
		};
		handle.addEventListener('pointerdown', e => {
			e.preventDefault();
			handle.setPointerCapture(e.pointerId);
			handle.classList.add('dragging');
			moved = false;
			handle.addEventListener('pointermove', moveTo);
		});
		var stop = _ => {
			handle.removeEventListener('pointermove', moveTo);
			handle.classList.remove('dragging');
			if (moved) document.getElementById(`${which}_h`).dispatchEvent(new Event('change'));
			moved = false;
		};
		handle.addEventListener('pointerup', stop);
		handle.addEventListener('pointercancel', stop);
	});
}

// the time next to each right-click option
async function updateMenuTimes() {
	var choices = await getChoices();
	document.querySelectorAll('#contextMenu [data-time]').forEach(el => {
		var c = choices[el.dataset.time];
		if (!c || !c.time) return el.innerHTML = '';
		var t = dayjs(c.time);
		el.innerHTML = (t.isSame(dayjs(), 'd') ? '' : t.format('ddd ')) + clockHtml(t.hour(), t.minute());
	});
}

function showBrowserNotes() {
	var browser = getBrowser();
	var note = document.querySelector(`#shortcut .${browser}-info`);
	if (note) note.classList.remove('hidden');
	var page = `${getBrowserName() === 'Edge' ? 'edge' : 'chrome'}://extensions/shortcuts`;
	var link = document.querySelector('#shortcut .chrome-info a');
	link.setAttribute('data-href', page);
	link.innerText = page;
	// Firefox also offers the menu on tabs (see buildContextMenus)
	if (browser === 'firefox') document.querySelector('#right-click .ff-tab').innerText = ', or a tab';
}

// the section you're reading is marked in the side menu
function setUpNav() {
	var links = [...document.querySelectorAll('.side a')];
	var sections = links.map(a => document.getElementById(a.getAttribute('href').slice(1)));
	var mark = _ => {
		// the last section whose top has passed a third of the way down the window (or the last one, at the bottom)
		var line = window.innerHeight / 3;
		var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
		var i = atBottom ? sections.length - 1 : Math.max(0, sections.findLastIndex(s => s && s.getBoundingClientRect().top <= line));
		links.forEach((a, j) => {
			a.classList.toggle('on', j === i);
			if (j === i) a.setAttribute('aria-current', 'true');
			else a.removeAttribute('aria-current');
		});
	};
	document.addEventListener('scroll', mark, { passive: true });
	window.addEventListener('resize', mark);
	mark();
}

async function updateKeyBindings() {
	var commands = await getKeyBindings();
	var bindings = document.querySelector('.bindings');
	if (!bindings) return;
	var choices = await getChoices();
	var customs = Object.values(choices).filter(o => o.custom);

	var splitShortcut = s => s.split(s.indexOf('+') > -1 ? '+' : '');
	var describe = c => {
		if (['_execute_action', '_execute_browser_action'].includes(c.name)) return 'Open the popup';
		if (c.name === 'nap-room') return 'Open Snoozed tabs';
		if (c.name.startsWith('custom-')) {
			var n = c.name.replace('custom-', ''), custom = customs[parseInt(n) - 1];
			return `Snooze with custom option ${n}${custom ? ': ' + custom.name : ' (none yet)'}`;
		}
		return c.description || (choices[c.name] ? `Snooze: ${choices[c.name].name}` : c.name);
	};
	// the ones that are set first
	commands.sort((a, b) => !a.shortcut - !b.shortcut);
	bindings.replaceChildren(...commands.map(c => {
		var row = document.createElement('tr');
		var name = Object.assign(document.createElement('td'), { innerText: describe(c) });
		var keys = document.createElement('td');
		if (c.shortcut) keys.append(...splitShortcut(c.shortcut).map(k => Object.assign(document.createElement('kbd'), { className: 'kbd', innerText: k })));
		else keys.append(Object.assign(document.createElement('span'), { className: 'unset', innerText: 'Not set' }));
		row.append(name, keys);
		return row;
	}));
}

async function resetSettings() {
	if (!confirm('Reset every setting to its default? Custom snooze options are deleted. Your snoozed tabs stay.\nThis can’t be undone.')) return;
	await updateSettings(DEFAULT_OPTIONS);
}

async function updateSettings(options) {
	await saveOptions(options);
	await setTheme();
	await fetchHourFormat();
	await renderSnoozeOptions();
	updateFormValues(options);
	await updateMenuTimes();
}

async function exportData() {
	var tabs = await getSnoozedTabs();
	var options = await getOptions();
	var exportData = { "tabs": tabs, "options": options };
	var now = dayjs();
	var element = document.createElement('a');
	element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData)));
	element.setAttribute('download', `BackAt9_export_${now.format('YYYY')}_${now.format('MM')}_${now.format('DD')}.txt`);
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
		showToast('.import-success', `${options ? 'Settings and ' : ''}${count} tab${count === 1 ? ' was' : 's were'} imported from ${e.target.files[0].name}`);
	} catch {
		showToast('.import-fail');
	}
	// otherwise picking the same file again doesn't fire 'change'
	e.target.value = '';
}

function fillAbout() {
	document.getElementById('version').innerText = `Back at 9, version ${chrome.runtime.getManifest().version}`;
}

window.onload = initialize

/*	SNOOZE OPTIONS 	*/
// Reorder and hide the popup's options, and add custom ones (see getChoices and getSnoozeOptionList in common.js)
var OPTION_EDITING = null;
var getSavedOptionList = async _ => getSnoozeOptionList(await getOptions('snoozeOptions'));

async function setUpSnoozeOptions() {
	var section = document.getElementById('snooze-options');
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
	if (c.kind === 'delay') return `In ${getDelayText(c)}`;
	var day = dayjs().day(c.weekday).format('dddd');
	if (c.time === 'morning' || c.time === 'evening') return `${day}, at the ${c.time} time`;
	return `${day}, ${clockText(c.time[0], c.time[1])}`;
}

async function renderSnoozeOptions() {
	if (!document.getElementById('snooze-options')) return;
	var list = await getSavedOptionList(), choices = await getChoices();
	var shownCount = list.filter(o => !o.hidden).length;
	// focus stays on the same button after a move, so the keyboard can keep moving an option
	var focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.focusKey : null;
	var button = (text, label, onclick, disabled, extra = {}) => {
		var b = Object.assign(document.createElement('button'), { type: 'button', title: label, disabled: !!disabled, className: extra.className || 'mini-btn' });
		if (extra.icon) b.append(Object.assign(document.createElement('i'), { className: 'ic' + (extra.flip ? ' flip' : '') }));
		else b.innerText = text;
		if (extra.icon) b.lastChild.style.setProperty('--i', `url(../icons/${extra.icon}.svg)`);
		if (extra.focusKey) b.dataset.focusKey = extra.focusKey;
		b.setAttribute('aria-label', label);
		b.onclick = onclick;
		return b;
	};
	document.querySelector('#snooze-options .option-list').replaceChildren(...list.map((o, i) => {
		var c = choices[o.id];
		var name = wrapInDiv({ className: 'option-name' });
		name.append(Object.assign(document.createElement('b'), { innerText: sayLabel(c.name, !!o.custom) }));
		if (o.custom) name.append(Object.assign(document.createElement('span'), { className: 'tag', innerText: 'Custom' }));
		name.append(Object.assign(document.createElement('small'), { innerText: o.hidden ? 'Hidden from the popup' : describeOption(o) }));
		var move = async step => {
			var l = [...list];
			[l[i], l[i + step]] = [l[i + step], l[i]];
			await saveSnoozeOptions(l);
		};
		var actions = wrapInDiv('option-actions',
			button('', `Move ${c.name} up`, _ => move(-1), i === 0, { className: 'ibtn', icon: 'up-arrow', focusKey: `${o.id}-up` }),
			button('', `Move ${c.name} down`, _ => move(1), i === list.length - 1, { className: 'ibtn', icon: 'up-arrow', flip: true, focusKey: `${o.id}-down` }),
			button(o.hidden ? 'Show' : 'Hide', `${o.hidden ? 'Show' : 'Hide'} ${c.name}`, async _ => {
				if (o.hidden && shownCount >= MAX_SHOWN_CHOICES) return showOptionMessage('The popup has room for ten options. Hide one first.');
				showOptionMessage();
				await saveSnoozeOptions(list.map(x => x.id !== o.id ? x : (o.hidden ? (({ hidden, ...rest }) => rest)(x) : Object.assign({}, x, { hidden: true }))));
			}, false, { focusKey: `${o.id}-hide` }));
		if (o.custom) actions.append(
			button('Edit', `Edit ${c.name}`, _ => editCustomOption(o)),
			button('Delete', `Delete ${c.name}`, async _ => {
				if (!confirm(`Delete the option “${c.name}”?`)) return;
				if (OPTION_EDITING === o.id) resetOptionForm();
				await saveSnoozeOptions(list.filter(x => x.id !== o.id));
			}, false, { className: 'mini-btn danger' }));
		var key = wrapInDiv({ className: 'option-key kbd', innerText: c.hidden ? '–' : c.key });
		key.setAttribute('aria-label', c.hidden ? 'No number key' : `Number key ${c.key}`);
		return wrapInDiv({ className: `option-row${o.hidden ? ' is-hidden' : ''}` }, key, name, actions);
	}));
	if (focused) {
		var again = document.querySelector(`#snooze-options [data-focus-key="${focused}"]`);
		if (again && !again.disabled) again.focus();
	}
	document.querySelector('#snooze-options .option-count').innerText = `${Math.min(shownCount, MAX_SHOWN_CHOICES)} of ${MAX_SHOWN_CHOICES} number keys used.`;
	await renderCustomMenuChoices(list, choices);
	updateKeyBindings();
}

// custom options can be added to the right-click menu like the built-in ones
async function renderCustomMenuChoices(list, choices) {
	var menu = document.getElementById('contextMenu'), selected = await getOptions('contextMenu') || [];
	menu.querySelectorAll('.custom-menu-choice').forEach(d => d.remove());
	list.filter(o => o.custom).forEach(o => {
		var input = Object.assign(document.createElement('input'), { type: 'checkbox', id: o.id, checked: selected.includes(o.id) });
		input.addEventListener('change', save);
		var label = document.createElement('label');
		label.htmlFor = o.id;
		label.append(Object.assign(document.createElement('span'), { innerText: sayLabel(choices[o.id].name, !!o.custom) }));
		menu.append(wrapInDiv('ck custom-menu-choice', input, label));
	});
}

function buildOptionForm() {
	var form = document.querySelector('#snooze-options .option-form');
	var weekdays = [...Array(7).keys()].map(d => `<option value="${d}">${dayjs().day(d).format('dddd')}</option>`).join('');
	var units = DELAY_UNITS.map(u => `<option value="${u}"${u === 'hour' ? ' selected' : ''}>${u}s</option>`).join('');
	form.innerHTML = `
		<h3 class="option-form-title">Add an option</h3>
		<div class="option-form-row">
			<select class="option-kind" aria-label="Kind of option"><option value="delay">Delay</option><option value="day">Day and time</option></select>
			<span class="for-delay">in <input type="number" class="option-amount" min="1" max="999" value="3" aria-label="How many"> <select class="option-unit" aria-label="Unit">${units}</select></span>
			<span class="for-day"><select class="option-weekday" aria-label="Day">${weekdays}</select> at <select class="option-time" aria-label="Time"><option value="morning">the morning time</option><option value="evening">the evening time</option><option value="set">a set time</option></select> <input type="time" class="option-clock" value="14:00" aria-label="Set time"></span>
		</div>
		<div class="option-form-row">
			<label class="option-label-wrap">Label <input type="text" class="option-label" maxlength="40"></label>
			<button type="button" class="btn primary option-save">Add</button>
			<button type="button" class="btn option-cancel">Cancel</button>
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
		if (!Number.isInteger(amount) || amount < 1 || amount > 999) return { error: 'Enter a whole number from 1 to 999.' };
		return { custom: { kind, amount, unit: form.querySelector('.option-unit').value } };
	}
	var time = form.querySelector('.option-time').value;
	if (time === 'set') {
		var [h, m] = (form.querySelector('.option-clock').value || '').split(':').map(Number);
		if (!Number.isInteger(h) || !Number.isInteger(m)) return { error: 'Enter a time.' };
		time = [h, m];
	}
	return { custom: { kind, weekday: parseInt(form.querySelector('.option-weekday').value), time } };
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
	form.scrollIntoView({ behavior: 'smooth', block: 'center' });
	form.querySelector('.option-kind').focus({ preventScroll: true });
}

async function saveCustomOption() {
	var read = await readOptionForm();
	if (read.error) return showOptionMessage(read.error);
	var label = document.querySelector('#snooze-options .option-label').value.trim();
	var list = await getSavedOptionList();
	if (OPTION_EDITING) {
		list = list.map(o => o.id !== OPTION_EDITING ? o : Object.assign({ id: o.id, custom: read.custom }, label ? { label } : {}, o.hidden ? { hidden: true } : {}));
	} else {
		if (list.filter(o => !o.hidden).length >= MAX_SHOWN_CHOICES) return showOptionMessage('The popup has room for ten options. Hide one, then add this.');
		var option = Object.assign({ id: `custom-${getRandomId()}`, custom: read.custom }, label ? { label } : {});
		// new options go after the last one shown, before the hidden ones
		var lastShown = list.map(o => !o.hidden).lastIndexOf(true);
		list.splice(lastShown + 1, 0, option);
	}
	resetOptionForm();
	await saveSnoozeOptions(list);
}
