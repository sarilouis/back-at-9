async function initialize() {
	await WEEK_START_READY;	// "Week starts on" decides where weeks begin
	// the name in the bar goes back to the top, as on the snoozed tabs page (without a # in the address, which names a setting)
	document.getElementById('brand').addEventListener('click', e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) });
	fillAbout();
	fillOptionNames();
	showBrowserNotes();
	setUpNav();
	setUpSearch();

	var options = await getOptions();
	options = upgradeSettings(options);

	await fetchHourFormat();
	try { updateFormValues(options) } catch (e) { }

	addListeners();
	await setUpSync();
	setUpDay();
	await setUpSnoozeOptions();
	await updateMenuTimes();
	showDrawnPage();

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
	['history', 'theme', 'notifications', 'badge', 'closeDelay', 'hourFormat', 'weekStart', 'comeBack', 'backup', 'syncWake'].forEach(o => {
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
	// the dialogs have their own lists, which aren't settings; data-local ones belong to this device (Sync)
	document.querySelectorAll('.settings-container select:not([data-local])').forEach(s => s.addEventListener('change', save));
	document.querySelectorAll('#contextMenu input').forEach(c => c.addEventListener('change', save));
	setUpSegments();

	document.addEventListener('visibilitychange', updateKeyBindings);

	document.querySelectorAll('a[data-highlight="history"]').forEach(a => a.addEventListener('click', e => highlightSetting('history')))

	document.getElementById('import').addEventListener('click', _ => document.getElementById('import_hidden').click());
	document.getElementById('import_hidden').addEventListener('change', e => {
		if (e.target.files[0]) importFile(e.target.files[0]);
		// otherwise picking the same file again doesn't fire 'change'
		e.target.value = '';
	});
	document.getElementById('export').addEventListener('click', openExportDialog);
	document.getElementById('paste-addresses').addEventListener('click', _ => openAddressesDialog());
	addDataDialogListeners();
	addDropListeners();
	chrome.storage.onChanged.addListener(changes => { if (changes.backups || changes.snoozedOptions) showBackupStatus() });
	showBackupStatus();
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

function showToast(selector, text, seconds = 4) {
	var el = document.querySelector(`.toast-zone ${selector}`);
	if (text) el.innerText = text;
	el.classList.add('toast');
	clearTimeout(el.timer);
	el.timer = setTimeout(_ => el.classList.remove('toast'), seconds * 1000);
}

async function save(e) {
	if (e && e.stopPropagation) e.stopPropagation();
	// resizeDropdowns() also sends 'change' to every list after settings are filled in: only a real change asks for permission
	if (e && e.target.id === 'backup' && e.target.value !== (e.target.getAttribute('data-orig-value') || 'off')) {
		// Downloads is an optional permission, asked for only when backups are turned on. The request has to come
		// straight from the person's change, before anything else is awaited, or Firefox refuses it.
		if (e.target.value !== 'off') {
			var granted = false;
			try { granted = await chrome.permissions.request({permissions: ['downloads']}) } catch (err) {}
			if (!granted) {
				e.target.value = e.target.getAttribute('data-orig-value') || 'off';
				return syncSegments();
			}
		} else {
			try { await chrome.permissions.remove({permissions: ['downloads']}) } catch (err) {}
		}
	}
	if (e && e.target.id === 'history') {
		var tabs = await getSnoozedTabs();
		var count = tabs.filter(t => t.opened && dayjs().isAfter(dayjs(t.opened).add(e.target.value, 'd'))).length;
		if (count > 0 && !window.confirm(tn('settings_history_confirm', count))) {
			return e.target.value = e.target.getAttribute('data-orig-value');
		}
	}

	SAVED_HERE = Date.now();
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

/*	SYNC 	*/
var SAVED_HERE = 0;
var SYNC_HOW = {
	Chrome: _ => t('settings_sync_how_chrome'),
	Edge: _ => t('settings_sync_how_edge'),
	Firefox: _ => t('settings_sync_how_firefox'),
};
async function setUpSync() {
	if (!syncAvailable()) {
		document.querySelector('#sync .sync-unavailable').hidden = false;
		document.querySelector('#sync .sync-switch').hidden = true;
		return;
	}
	document.querySelector('#sync .sync-how').innerText = (SYNC_HOW[getBrowserName()] || SYNC_HOW.Chrome)();
	var onSelect = document.getElementById('syncOn');
	onSelect.addEventListener('change', async _ => {
		onSelect.value === 'on' ? await turnSyncOn() : await turnSyncOff();
	});
	var name = document.getElementById('deviceName');
	var saveName = async _ => {
		var value = name.value.trim() || await defaultDeviceName();
		name.value = value;
		if (value !== (await getSyncConfig()).name) await setSyncConfig({name: value});
	};
	name.addEventListener('change', saveName);
	name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur() });
	document.getElementById('sync-remove').addEventListener('click', async _ => {
		if (!confirm(t('settings_sync_remove_confirm'))) return;
		await turnSyncOff(true);
		showToast('.import-success', t('settings_sync_removed'));
	});
	chrome.storage.onChanged.addListener((changes, area) => {
		if (area === 'sync' || changes.syncConfig || changes.syncState) showSync();
		// settings that came from another device: show them (not the ones this page has just saved)
		if (area === 'local' && changes.snoozedOptions && changes.snoozedOptions.newValue && Date.now() - SAVED_HERE > 2000) refreshFromSync(changes.snoozedOptions.newValue);
	});
	await showSync();
	setInterval(showSync, 30000);	// "synced a minute ago" moves on
}
async function refreshFromSync(options) {
	await setTheme();
	await fetchHourFormat();
	updateFormValues(upgradeSettings(Object.assign({}, options)));
	await renderSnoozeOptions();
	await updateMenuTimes();
}
async function showSync() {
	var [config, state, devices] = await Promise.all([getSyncConfig(), getSyncState(), getSyncDevices()]);
	var onSelect = document.getElementById('syncOn');
	onSelect.value = config.on ? 'on' : 'off';
	syncSegments();
	document.querySelectorAll('#sync .sync-on').forEach(f => f.hidden = !config.on);
	var name = document.getElementById('deviceName');
	if (document.activeElement !== name) name.value = config.name || '';
	if (!config.on) return;

	var status = [], kb = n => (n / 1024).toFixed(1).replace(/\.0$/, '');
	if (state.lastSync) status.push(dayjs(state.lastSync).isSame(dayjs(), 'd') ? t('settings_sync_last_today', formatClock(state.lastSync)) : t('settings_sync_last', dayjs(state.lastSync).format(t('settings_fmt_short_date')), formatClock(state.lastSync)));
	else status.push(t('settings_sync_syncing'));
	if (state.bytes !== undefined) status.push(t('settings_sync_used', kb(state.bytes), kb(SYNC_LIMITS.total)));
	var unsynced = (state.unsynced || []).length;
	if (unsynced) status.push(tn('settings_sync_unsynced', unsynced));
	if (state.error) status.push(t('settings_sync_error', state.error));
	document.getElementById('sync-status').innerText = status.join(' ');
	var share = Math.min(1, (state.bytes || 0) / SYNC_LIMITS.total);
	var meter = document.querySelector('#sync .sync-meter');
	meter.style.setProperty('--used', `${(share * 100).toFixed(1)}%`);
	meter.classList.toggle('full', !!unsynced || share > .9);
	highlightSetting('sync-status', !!unsynced);

	var others = Object.entries(devices).filter(([id]) => id !== config.device).sort(([, a], [, b]) => (b.a || 0) - (a.a || 0));
	document.getElementById('sync-devices').innerText = others.length
		? t('settings_sync_also', new Intl.ListFormat(LOCALE, {type: 'unit', style: 'short'}).format(others.map(([, d]) => t('settings_sync_device', d.n || t('settings_sync_another_device'), formatDay(d.a)))))
		: t('settings_sync_alone');
}

/*	YOUR DAY: a 24-hour ruler with the morning and evening times on it. The selects stay the real inputs. 	*/
var DAY_MINUTES = 24 * 60;
var clockText = (h, m) => dayjs().hour(h).minute(m).format(HOUR_FORMAT === 24 ? 'HH:mm' : t('settings_fmt_clock'));
// "9:00<i>am</i>": the am or pm in small type
var clockHtml = (h, m) => {
	var s = escapeHTML(clockText(h, m));
	if (HOUR_FORMAT === 24) return s;
	var a = escapeHTML(dayjs().hour(h).format('a'));
	return s.endsWith(' ' + a) ? `${s.slice(0, -a.length - 1)}<i>${a}</i>` : s;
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
		var label = HOUR_FORMAT === 24 ? String(h).padStart(2, '0') : dayjs().hour(h % 24).format(t('settings_fmt_ruler_hour'));
		return `<span class="h" style="left:${pct([h, 0])}">${escapeHTML(label)}</span>`;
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
	document.querySelectorAll('.am-pm-label').forEach((l, i) => {
		l.hidden = HOUR_FORMAT === 24;
		l.textContent = dayjs().hour(i ? 18 : 9).format('a');
	});

	var label = getEveningLabel(evening[0]);
	document.querySelector('.evening-hint').innerText = t('settings_evening_hint', clockText(...evening), label.charAt(0) + label.slice(1).toLowerCase(), clockText(17, 0), clockText(20, 0));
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
	// the built-in options' names, as the popup says them
	document.querySelectorAll('#contextMenu .ck > input').forEach(input => {
		var c = choices[input.id];
		if (!c || input.closest('.custom-menu-choice')) return;
		var name = sayLabel(c.name, false);
		input.parentElement.querySelector('label > span').innerText = name;
		var select = input.parentElement.querySelector('select');
		if (select) select.setAttribute('aria-label', t('settings_menu_time_of_day', name));
	});
	document.querySelectorAll('#contextMenu [data-time]').forEach(el => {
		var c = choices[el.dataset.time];
		if (!c || !c.time) return el.innerHTML = '';
		var time = dayjs(c.time);
		el.innerHTML = (time.isSame(dayjs(), 'd') ? '' : escapeHTML(time.format(t('settings_fmt_menu_day'))) + ' ') + clockHtml(time.hour(), time.minute());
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
	if (browser === 'firefox') document.querySelector('#right-click .menu-intro').textContent = t('settings_menu_intro_firefox');
}

// the section you're reading is marked in the side menu
function setUpNav() {
	var links = [...document.querySelectorAll('.side a')];
	var sections = links.map(a => document.getElementById(a.getAttribute('href').slice(1)));
	var mark = _ => {
		// the last section whose top has passed a third of the way down the window (or the last one, at the bottom)
		var line = window.innerHeight / 3;
		var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
		// sections a search has hidden don't count
		var shown = sections.map((s, j) => s && !s.classList.contains('search-miss') ? j : -1).filter(j => j > -1);
		var i = atBottom ? shown.at(-1) : (shown.findLast(j => sections[j].getBoundingClientRect().top <= line) ?? shown[0]);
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

// Search: keep the rows and sections that have every word (in the row or its section's heading), and highlight the words
function setUpSearch() {
	var input = document.getElementById('search');
	var main = document.getElementById('settings-main');
	var none = main.querySelector('.no-results');
	var sections = [...main.querySelectorAll(':scope > section, :scope > footer')];
	var navFor = id => document.querySelector(`.side a[href="#${id}"]`);
	var fold = t => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
	var norm = t => fold(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
	// words to find a setting by that aren't on the page
	var keywordsOf = el => el.dataset.i18nKeywords ? t(el.dataset.i18nKeywords) : '';
	var keywords = el => [el, ...el.querySelectorAll('[data-i18n-keywords]')].map(keywordsOf).join(' ');
	var shown = el => !el.closest('[hidden], .hidden');
	var lastQuery = '';

	var run = _ => {
		var words = norm(input.value).split(/\s+/).filter(Boolean);
		var searching = words.length > 0;
		document.body.classList.toggle('searching', searching);
		var any = false;
		sections.forEach(section => {
			var head = norm([...section.querySelectorAll(':scope > h2, :scope > .sh2')].map(e => e.textContent).join(' ') + ' ' + keywordsOf(section));
			var rows = [...section.querySelectorAll(':scope > .f, .checks > .ck, .option-row, .bindings > tr')];
			var whole = words.every(w => head.includes(w));
			var hits = 0;
			rows.forEach(row => {
				var text = head + ' ' + norm(row.textContent + ' ' + keywords(row));
				var hit = !searching || whole || words.every(w => text.includes(w));
				row.classList.toggle('search-miss', !hit);
				if (hit && shown(row)) hits++;
			});
			// a section with no rows of its own (the About footer) is matched on all its text
			var visible = !searching || whole || hits > 0 || (!rows.length && words.every(w => norm(section.textContent).includes(w)));
			section.classList.toggle('search-miss', !visible);
			var link = navFor(section.id);
			if (link) link.classList.toggle('search-miss', !visible);
			any ||= visible;
		});
		none.hidden = any;
		var message = any ? '' : t('settings_search_none', input.value.trim());
		if (none.textContent !== message) none.textContent = message;	// only on a change: the observer below watches this
		highlight(searching ? words : []);
		if (input.value !== lastQuery) window.scrollTo({ top: 0, behavior: 'instant' });
		lastQuery = input.value;
		window.dispatchEvent(new Event('resize'));	// setUpNav marks the section now in view
	};

	var highlight = words => {
		if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
		if (!words.length) return CSS.highlights.delete('settings-search');
		var ranges = [];
		var walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
			acceptNode: n => {
				var el = n.parentElement;
				if (!el || el.closest('select, script, .search-miss, [hidden], .hidden')) return NodeFilter.FILTER_REJECT;
				return NodeFilter.FILTER_ACCEPT;
			}
		});
		for (var n; n = walker.nextNode();) {
			var text = fold(n.data);
			words.forEach(w => {
				for (var i = text.indexOf(w); i > -1; i = text.indexOf(w, i + w.length)) {
					var r = new Range();
					r.setStart(n, i);
					r.setEnd(n, i + w.length);
					ranges.push(r);
				}
			});
		}
		CSS.highlights.set('settings-search', new Highlight(...ranges));
	};

	input.addEventListener('input', run);
	input.addEventListener('keydown', e => {
		if (e.key === 'Escape') {
			e.preventDefault();
			if (input.value) { input.value = ''; run() }
			else input.blur();
		}
		// Enter: go to the first setting found
		if (e.key === 'Enter' && input.value.trim()) {
			e.preventDefault();
			var first = [...main.querySelectorAll('.f, .ck, .option-row, .bindings > tr')].find(r => r.checkVisibility ? r.checkVisibility() : r.offsetParent);
			var control = first && first.querySelector('button:not([disabled]), select:not([hidden]), input:not([type="file"]):not([hidden]), a[href], code[tabindex]');
			if (control) { control.focus(); first.scrollIntoView({ block: 'center' }) }
		}
	});
	// "/" or Ctrl+F (⌘F) searches, as on the snoozed tabs page
	document.addEventListener('keydown', e => {
		var active = document.activeElement;
		var typing = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
		if (document.querySelector('dialog[open]')) return;
		if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f')) {
			e.preventDefault();
			input.focus();
			input.select();
		}
	});
	// rows drawn later (snooze options, shortcuts) follow the search too
	var again;
	new MutationObserver(_ => {
		if (!input.value.trim()) return;
		clearTimeout(again);
		again = setTimeout(run, 50);
	}).observe(main, { childList: true, subtree: true });
}

async function updateKeyBindings() {
	var commands = await getKeyBindings();
	var bindings = document.querySelector('.bindings');
	if (!bindings) return;
	var choices = await getChoices();
	var customs = Object.values(choices).filter(o => o.custom);

	var splitShortcut = s => s.split(s.indexOf('+') > -1 ? '+' : '');
	var describe = c => {
		if (['_execute_action', '_execute_browser_action'].includes(c.name)) return t('settings_key_popup');
		if (c.name === 'nap-room') return t('settings_key_snoozed');
		if (c.name.startsWith('custom-')) {
			var n = c.name.replace('custom-', ''), custom = customs[parseInt(n) - 1];
			return custom ? t('settings_key_custom', n, custom.name) : t('settings_key_custom_none', n);
		}
		return c.description || (choices[c.name] ? t('settings_key_snooze', choices[c.name].name) : c.name);
	};
	// the ones that are set first
	commands.sort((a, b) => !a.shortcut - !b.shortcut);
	bindings.replaceChildren(...commands.map(c => {
		var row = document.createElement('tr');
		var name = Object.assign(document.createElement('td'), { innerText: describe(c) });
		var keys = document.createElement('td');
		if (c.shortcut) keys.append(...splitShortcut(c.shortcut).map(k => Object.assign(document.createElement('kbd'), { className: 'kbd', innerText: k })));
		else keys.append(Object.assign(document.createElement('span'), { className: 'unset', innerText: t('settings_key_not_set') }));
		row.append(name, keys);
		return row;
	}));
}

async function resetSettings() {
	if (!confirm(t('settings_reset_confirm'))) return;
	// automatic backups go back to off, so give back the downloads permission they asked for, as the Off button does
	try { await chrome.permissions.remove({permissions: ['downloads']}) } catch (e) {}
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

/*	EXPORT, IMPORT AND BACKUPS	*/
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

	['export-sleeping', 'export-history', 'export-settings'].forEach(id => document.getElementById(id).addEventListener('change', updateExportDialog));
	['export-json', 'export-html'].forEach(id => document.getElementById(id).addEventListener('click', e => {
		document.querySelectorAll('#export-dialog [role="radio"]').forEach(b => b.setAttribute('aria-checked', b === e.currentTarget));
		updateExportDialog();
	}));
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
	d.querySelector('label[for="export-sleeping"] .count').innerText = sleeping(tabs).length;
	d.querySelector('label[for="export-history"] .count').innerText = tabs.length - sleeping(tabs).length;
	updateExportDialog();
	d.showModal();
}
var exportAsList = _ => document.getElementById('export-html').getAttribute('aria-checked') === 'true';
function updateExportDialog() {
	var html = exportAsList();
	document.querySelector('#export-dialog .export-hint').innerText = html
		? t('settings_export_list_hint')
		: t('settings_export_file_hint');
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
	if (exportAsList()) {
		var data = await buildExport(Object.assign(what, {settings: false}));
		downloadFile(buildReadableExport(data.tabs), 'text/html', `BackAt9_tabs_${dateStamp()}.html`);
	} else {
		var data = await buildExport(what);
		downloadFile(JSON.stringify(data), 'application/json', `BackAt9_export_${dateStamp()}.json`);
	}
	document.getElementById('export-dialog').close();
}

var escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
function buildReadableExport(tabs) {
	var format = t('settings_fmt_full', getHourFormat(true));
	var link = e => isValid(e) ? `<a href="${escapeHtml(e.url)}">${escapeHtml(e.title || e.url)}</a>` : escapeHtml(e.title || e.url);
	var when = e => {
		if (e.opened) return t('settings_list_came_back', dayjs(e.opened).format(format));
		if (e.startUp || (e.repeat && e.repeat.type === 'startup')) return e.repeat ? t('settings_list_startup_repeats', getBrowserName()) : t('settings_list_startup', getBrowserName());
		var at = dayjs(e.wakeUpTime).format(format);
		if (e.repeat) return e.paused ? t('settings_list_back_repeats_paused', at) : t('settings_list_back_repeats', at);
		return e.paused ? t('settings_list_back_paused', at) : t('settings_list_back', at);
	}
	var item = e => e.tabs
		? `<li>${escapeHtml(e.title)} <span class="when">${escapeHtml(when(e))}</span><ul>${e.tabs.map(tab => `<li>${link(tab)}</li>`).join('')}</ul></li>`
		: `<li>${link(e)} <span class="when">${escapeHtml(when(e))}</span></li>`;
	var section = (title, list) => list.length ? `<h2>${escapeHtml(title)} <span>${list.length}</span></h2><ul>${list.map(item).join('')}</ul>` : '';
	var snoozed = sleeping(tabs).sort((a, b) => a.wakeUpTime - b.wakeUpTime);
	var history = tabs.filter(e => e.opened).sort((a, b) => b.opened - a.opened);
	// Back at 9's colours; the page stands alone, so it uses the system's fonts
	return `<!DOCTYPE html>
<html lang="${escapeHtml(LOCALE)}" dir="${t('@@bidi_dir')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(t('settings_list_title', dayjs().format(t('settings_fmt_date'))))}</title>
<style>
body{--ink:#14228A;--ink2:#4F5A8C;--rule:#E1E5F4;--rail:#3352F2;--paper:#fff;font:15px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;max-width:46em;margin:40px auto;padding:0 20px;color:var(--ink);background:var(--paper)}
h1{font-size:22px;letter-spacing:-.02em;margin:0}h1+p{color:var(--ink2);font-size:13.5px;margin:2px 0 0}
h2{font-size:17px;margin:32px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--rule)}h2 span{color:var(--ink2);font-weight:400}
ul{padding-inline-start:1.2em;margin:0}li{margin:6px 0}ul ul li{margin:2px 0}a{color:var(--rail);text-underline-offset:.18em}
.when{display:block;color:var(--ink2);font-size:12.5px}ul ul .when{display:inline}
@media (prefers-color-scheme:dark){body{--ink:#E6EAFF;--ink2:#A3ACD9;--rule:#20285A;--rail:#7F95FF;--paper:#0B0F26}}
</style></head><body>
<h1>Back at 9</h1><p>${escapeHtml(t('settings_list_exported', dayjs().format(format)))}</p>
${section(t('settings_list_snoozed'), snoozed)}${section(t('settings_history_tabs'), history)}${!snoozed.length && !history.length ? `<p>${escapeHtml(t('settings_list_none'))}</p>` : ''}
</body></html>`;
}

/*	IMPORT	*/
var PENDING_IMPORT = null;

async function importFile(file) {
	var text;
	try { text = await file.text() } catch (e) { return showToast('.import-fail', t('settings_import_unreadable', file.name)) }
	var data;
	try { data = JSON.parse(text) } catch (e) {}
	if (data !== undefined) {
		var backup = readBackup(data);
		if (backup.error) return showToast('.import-fail', BACKUP_ERRORS[backup.error](file.name));
		return openImportDialog(backup, file.name);
	}
	// not a backup: look for addresses, in a list or a page of links
	var addresses = extractAddresses(text);
	if (addresses.length === 0) return showToast('.import-fail', t('settings_import_nothing', file.name));
	openAddressesDialog(addresses.map(a => a.url).join('\n'), addresses);
}

// what's wrong with a file, by readBackup's error
var BACKUP_ERRORS = {
	other: name => t('settings_import_not_export', name),
	newer: name => t('settings_import_newer', name),
	empty: name => t('settings_import_empty', name),
};
// Back at 9's exports, the {tabs, options} files from before (Pillowtab and Snoozz), and Snoozz's oldest files: an array of tabs
function readBackup(data) {
	if (Array.isArray(data)) return {tabs: data, older: true};
	if (!data || typeof data !== 'object') return {error: 'other'};
	var hasTabs = Array.isArray(data.tabs), hasOptions = data.options && typeof data.options === 'object' && !Array.isArray(data.options);
	if (data.format !== EXPORT_FORMAT && !(hasTabs && hasOptions)) return {error: 'other'};
	if (data.version > EXPORT_VERSION) return {error: 'newer'};
	if (!hasTabs && !hasOptions) return {error: 'empty'};
	// older: no format field, so it may be from Snoozz (or from Back at 9 before it had one)
	return {tabs: hasTabs ? data.tabs : [], options: hasOptions ? data.options : undefined, app: data.app, exported: data.exported, older: data.format !== EXPORT_FORMAT};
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
	if (backup.exported && !isNaN(dayjs(backup.exported).valueOf())) source.push(t('settings_import_exported', dayjs(backup.exported).format(t('settings_fmt_date'))));
	if (backup.app) source.push(t('settings_import_app', backup.app));
	d.querySelector('.source').innerText = source.join(' · ');
	d.querySelector('.source').hidden = source.length === 0;
	d.querySelector('.settings-choice').hidden = !backup.options;
	d.querySelector('.from-snoozz').hidden = !backup.older;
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
	var toAdd = list => {
		var asleep = list.filter(e => !e.opened).length, woke = list.length - asleep;
		if (asleep && woke) return t('settings_import_add_both', tn('settings_import_snoozed', asleep), tn('settings_import_for_history', woke));
		return t('settings_import_add', asleep ? tn('settings_import_snoozed', asleep) : tn('settings_import_for_history', woke));
	}
	var lines = [];
	if (plan.add.length) lines.push(toAdd(plan.add));
	if (plan.update.length) lines.push(tn('settings_import_update', plan.update.length));
	if (plan.same) lines.push(tn('settings_import_same', plan.same));
	if (plan.expired) lines.push(tn('settings_import_expired', plan.expired, historyPeriod(plan.historyDays)));
	if (plan.invalid) lines.push(tn('settings_import_invalid', plan.invalid));
	if (!lines.length) lines.push(t('settings_import_no_tabs'));
	var ul = d.querySelector('.summary');
	ul.innerText = '';
	lines.forEach(l => ul.append(Object.assign(document.createElement('li'), {innerText: l})));

	d.querySelector('.overdue').hidden = plan.overdue.length === 0;
	d.querySelector('.overdue-text').innerText = tn('settings_import_overdue', plan.overdue.length);
	document.getElementById('import-go').disabled = !plan.add.length && !plan.update.length && !withSettings;
}

async function doImport() {
	if (!PENDING_IMPORT || !PENDING_IMPORT.plan) return;
	var {backup, fileName, plan} = PENDING_IMPORT;
	var withSettings = document.getElementById('import-settings').checked && !!backup.options;
	var overdueChoice = document.querySelector('input[name="import-overdue"]:checked').value;
	document.getElementById('import-dialog').close();

	var now = dayjs(), entries = plan.add.concat(plan.update), overdueIds = plan.overdue.map(t => t.id), step = 0;
	for (var entry of entries) {
		if (entry.opened || entry.paused || entry.wakeUpTime > now.valueOf()) continue;
		if (entry.repeat) entry.wakeUpTime = await calculateNextSnoozeTime(entry.repeat) || now.add(1, 'h').valueOf();
		else if (entry.startUp) entry.wakeUpTime = now.add(20, 'y').valueOf();
		else if (overdueIds.includes(entry.id) && overdueChoice === 'hour') entry.wakeUpTime = now.add(1, 'h').valueOf();
		else if (overdueIds.includes(entry.id) && overdueChoice === 'spread') entry.wakeUpTime = now.add(10 * ++step, 'm').valueOf();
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
			await saveTabs(current.filter(e => !replaced.includes(e.id)).concat(entries));
		}
	} catch (e) {
		return showToast('.import-fail', t('settings_import_failed', fileName));
	}
	var parts = [];
	if (plan.add.length) parts.push(tn('settings_import_added', plan.add.length));
	if (plan.update.length) parts.push(t('settings_import_updated', plan.update.length));
	if (withSettings) parts.push(t('settings_import_replaced'));
	var text = parts.length === 3 ? t('settings_list_three', ...parts) : parts.length === 2 ? t('settings_list_two', ...parts) : parts[0] || t('settings_import_nothing_new');
	text = t('settings_import_done', fileName, text.charAt(0).toUpperCase() + text.slice(1));
	// coming from Snoozz: the shortcuts set for it don't carry over
	if (backup.older && entries.length) return showToast('.import-success', t('settings_import_done_snoozz', text), 8);
	showToast('.import-success', text);
}

/*	A LIST OF ADDRESSES	*/
// Addresses from a page of links (a bookmarks export, Back at 9's readable list) or from plain text, in order and without repeats.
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

async function openAddressesDialog(text = '', addresses = []) {
	ADDRESS_TITLES = new Map(addresses.filter(a => a.title).map(a => [a.url, a.title]));
	var choices = await getChoices();
	var select = document.getElementById('addresses-when');
	var previous = select.value;
	select.innerText = '';
	// the popup's options, in the person's order, with their own options and without hidden ones or times already past
	Object.entries(choices).filter(([id, c]) => !c.hidden && !c.disabled).forEach(([id, c]) => select.append(Object.assign(document.createElement('option'), {value: id, innerText: c.name || c.label})));
	if (previous && select.querySelector(`option[value="${previous}"]`)) select.value = previous;
	else if (select.querySelector('option[value="tom-morning"]')) select.value = 'tom-morning';
	document.getElementById('addresses-text').value = text;
	document.getElementById('addresses-together').checked = false;
	document.getElementById('addresses-dialog').showModal();
	await updateAddressesDialog();
	if (!text) document.getElementById('addresses-text').focus();
}

async function addressesWakeTime(choice) {
	if (choice === 'startup') return dayjs().add(20, 'y');
	if (['weekend', 'monday', 'week', 'month'].includes(choice)) return getTimeWithModifier(choice);
	// an option deleted since the dialog was filled in (importing settings replaces the snooze options)
	var c = await getChoices(choice);
	return c ? dayjs(c.time) : undefined;
}

var addressesUpdate = 0;
async function updateAddressesDialog() {
	// resizeDropdowns() sends 'change' to this list too, even while the dialog is closed
	if (!document.getElementById('addresses-dialog').open) return;
	var mine = ++addressesUpdate;
	var addresses = extractAddresses(document.getElementById('addresses-text').value);
	var choice = document.getElementById('addresses-when').value;
	var time = await addressesWakeTime(choice);
	// a later update (more typing, another choice) has already started
	if (mine !== addressesUpdate) return;
	var when = choice === 'startup' || (time && time.format(t('settings_fmt_day_when', getHourFormat(true))));
	document.querySelector('#addresses-dialog .addresses-count').innerText = !addresses.length ? t('settings_addresses_none')
		: choice === 'startup' ? tn('settings_addresses_startup', addresses.length, getBrowserName())
		: when ? tn('settings_addresses_back', addresses.length, when)
		: t('settings_addresses_choose');
	document.querySelector('#addresses-dialog .together').hidden = addresses.length < 2;
	document.getElementById('addresses-go').disabled = addresses.length === 0 || !when;
}

async function doSnoozeAddresses() {
	var addresses = extractAddresses(document.getElementById('addresses-text').value);
	if (!addresses.length) return;
	var choice = document.getElementById('addresses-when').value;
	var time = await addressesWakeTime(choice);
	if (!time) return;
	var wakeUpTime = time.valueOf();
	var now = dayjs().valueOf();
	var tabs = addresses.map(a => ({url: a.url, title: a.title || ADDRESS_TITLES.get(a.url) || getBetterUrl(a.url)}));
	var base = Object.assign({wakeUpTime, timeCreated: now}, choice === 'startup' ? {startUp: true} : {});
	var entries = document.getElementById('addresses-together').checked && tabs.length > 1
		? [Object.assign({id: getRandomId(), title: getWindowTitle(tabs), tabs}, base)]
		: tabs.map(t => Object.assign({id: getRandomId()}, t, base));
	await saveTabs((await getSnoozedTabs()).concat(entries));
	document.getElementById('addresses-dialog').close();
	showToast('.import-success', entries.length === 1 && tabs.length > 1 ? tn('settings_addresses_snoozed_window', tabs.length) : tn('settings_addresses_snoozed', tabs.length));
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
	if (state.last) el.append(t('settings_backup_last', dayjs(state.last).format(t('settings_fmt_date_when', getHourFormat(true)))) + ' ');
	if (await hasDownloadsPermission()) {
		var now = Object.assign(document.createElement('button'), {type: 'button', className: 'link', innerText: t('settings_backup_now')});
		now.onclick = async _ => {
			var done = await runBackup(true);
			showToast(done ? '.import-success' : '.import-fail', done ? t('settings_backup_saved', BACKUP_FOLDER) : t('settings_backup_failed'));
		};
		el.append(now);
	}
	el.hidden = !el.childNodes.length;
}

function fillAbout() {
	document.getElementById('version').innerText = t('settings_version', chrome.runtime.getManifest().version);
}

// "24 hours", "1 month": how long the history setting keeps tabs that have come back
var HISTORY_PERIODS = {1: ['h', 24], 2: ['h', 48], 3: ['h', 72], 30: ['M', 1], 90: ['M', 3], 182: ['M', 6], 365: ['y', 1]};
function historyPeriod(days) {
	var [unit, n] = HISTORY_PERIODS[days] || ['d', parseInt(days)];
	return {h: _ => tn('settings_hours', n), d: _ => tn('settings_days', n), M: _ => tn('settings_months', n), y: _ => tn('settings_years', n)}[unit]();
}
// the names in lists that come from the language: the history periods and the days of the week
function fillOptionNames() {
	document.querySelectorAll('#history option').forEach(o => o.textContent = o.value === '99999' ? t('settings_history_never') : t('settings_history_after', historyPeriod(o.value)));
	document.querySelectorAll('#weekStart option').forEach(o => o.textContent = dayjs().day(parseInt(o.value)).format('dddd'));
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
		if (!confirm(t('settings_options_reset_confirm') + (custom ? '\n' + tn('settings_options_reset_custom', custom) : ''))) return;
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
	if (!o.custom) return t('settings_option_built_in');
	var c = o.custom;
	if (c.kind === 'delay') return getCustomOptionLabel(c);
	var day = dayjs().day(c.weekday).format('dddd');
	if (c.time === 'morning') return t('settings_option_day_morning', day);
	if (c.time === 'evening') return t('settings_option_day_evening', day);
	return t('settings_option_day_time', day, clockText(c.time[0], c.time[1]));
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
		if (o.custom) name.append(Object.assign(document.createElement('span'), { className: 'tag', innerText: t('settings_option_custom') }));
		name.append(Object.assign(document.createElement('small'), { innerText: o.hidden ? t('settings_option_hidden') : describeOption(o) }));
		var move = async step => {
			var l = [...list];
			[l[i], l[i + step]] = [l[i + step], l[i]];
			await saveSnoozeOptions(l);
		};
		var actions = wrapInDiv('option-actions',
			button('', t('settings_option_up', c.name), _ => move(-1), i === 0, { className: 'ibtn', icon: 'up-arrow', focusKey: `${o.id}-up` }),
			button('', t('settings_option_down', c.name), _ => move(1), i === list.length - 1, { className: 'ibtn', icon: 'up-arrow', flip: true, focusKey: `${o.id}-down` }),
			button(o.hidden ? t('settings_option_show') : t('settings_option_hide'), o.hidden ? t('settings_option_show_named', c.name) : t('settings_option_hide_named', c.name), async _ => {
				if (o.hidden && shownCount >= MAX_SHOWN_CHOICES) return showOptionMessage(t('settings_option_full'));
				showOptionMessage();
				await saveSnoozeOptions(list.map(x => x.id !== o.id ? x : (o.hidden ? (({ hidden, ...rest }) => rest)(x) : Object.assign({}, x, { hidden: true }))));
			}, false, { focusKey: `${o.id}-hide` }));
		if (o.custom) actions.append(
			button(t('settings_option_edit'), t('settings_option_edit_named', c.name), _ => editCustomOption(o)),
			button(t('settings_option_delete'), t('settings_option_delete_named', c.name), async _ => {
				if (!confirm(t('settings_option_delete_confirm', c.name))) return;
				if (OPTION_EDITING === o.id) resetOptionForm();
				await saveSnoozeOptions(list.filter(x => x.id !== o.id));
			}, false, { className: 'mini-btn danger' }));
		var key = wrapInDiv({ className: 'option-key kbd', innerText: c.hidden ? '–' : c.key });
		key.setAttribute('aria-label', c.hidden ? t('settings_option_no_key') : t('settings_option_key', c.key));
		return wrapInDiv({ className: `option-row${o.hidden ? ' is-hidden' : ''}` }, key, name, actions);
	}));
	if (focused) {
		var again = document.querySelector(`#snooze-options [data-focus-key="${focused}"]`);
		if (again && !again.disabled) again.focus();
	}
	document.querySelector('#snooze-options .option-count').innerText = t('settings_option_count', Math.min(shownCount, MAX_SHOWN_CHOICES), MAX_SHOWN_CHOICES);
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

// the units in the option form's list
var UNIT_NAMES = {
	minute: _ => t('settings_unit_minutes'),
	hour: _ => t('settings_unit_hours'),
	day: _ => t('settings_unit_days'),
	week: _ => t('settings_unit_weeks'),
	month: _ => t('settings_unit_months'),
};
function buildOptionForm() {
	var form = document.querySelector('#snooze-options .option-form');
	// listed from the "Week starts on" day
	var weekdays = [...Array(7).keys()].map(d => (d + (dayjs.Ls[dayjs.locale()].weekStart || 0)) % 7).map(d => `<option value="${d}">${escapeHTML(dayjs().day(d).format('dddd'))}</option>`).join('');
	var units = DELAY_UNITS.map(u => `<option value="${u}"${u === 'hour' ? ' selected' : ''}>${escapeHTML(UNIT_NAMES[u]())}</option>`).join('');
	form.innerHTML = `
		<h3 class="option-form-title" data-i18n="settings_form_add_title"></h3>
		<div class="option-form-row">
			<select class="option-kind" data-i18n-aria-label="settings_form_kind"><option value="delay" data-i18n="settings_form_delay"></option><option value="day" data-i18n="settings_form_day"></option></select>
			<span class="for-delay" data-i18n-nodes="settings_form_in"><input type="number" class="option-amount" min="1" max="999" value="3" data-i18n-aria-label="settings_form_amount"><select class="option-unit" data-i18n-aria-label="settings_form_unit">${units}</select></span>
			<span class="for-day" data-i18n-nodes="settings_form_at"><select class="option-weekday" data-i18n-aria-label="settings_form_weekday">${weekdays}</select><select class="option-time" data-i18n-aria-label="settings_form_time"><option value="morning" data-i18n="settings_form_morning"></option><option value="evening" data-i18n="settings_form_evening"></option><option value="set" data-i18n="settings_form_set"></option></select><input type="time" class="option-clock" value="14:00" data-i18n-aria-label="settings_form_clock"></span>
		</div>
		<div class="option-form-row">
			<label class="option-label-wrap" data-i18n-nodes="settings_form_label"><input type="text" class="option-label" maxlength="40"></label>
			<button type="button" class="btn primary option-save" data-i18n="settings_form_add"></button>
			<button type="button" class="btn option-cancel" data-i18n="settings_cancel"></button>
		</div>
		<div class="option-error" role="status"></div>`;
	localizePage(form);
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
		if (!Number.isInteger(amount) || amount < 1 || amount > 999) return { error: t('settings_form_bad_amount') };
		return { custom: { kind, amount, unit: form.querySelector('.option-unit').value } };
	}
	var time = form.querySelector('.option-time').value;
	if (time === 'set') {
		var [h, m] = (form.querySelector('.option-clock').value || '').split(':').map(Number);
		if (!Number.isInteger(h) || !Number.isInteger(m)) return { error: t('settings_form_no_time') };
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
	form.querySelector('.option-form-title').innerText = t('settings_form_add_title');
	form.querySelector('.option-save').innerText = t('settings_form_add');
	form.querySelector('.option-cancel').hidden = true;
	form.querySelector('.option-label').value = '';
	showOptionMessage();
	updateOptionForm();
}

function editCustomOption(o) {
	var form = document.querySelector('#snooze-options .option-form'), c = o.custom;
	OPTION_EDITING = o.id;
	form.querySelector('.option-form-title').innerText = t('settings_form_edit_title');
	form.querySelector('.option-save').innerText = t('settings_form_save');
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
		if (list.filter(o => !o.hidden).length >= MAX_SHOWN_CHOICES) return showOptionMessage(t('settings_form_full'));
		var option = Object.assign({ id: `custom-${getRandomId()}`, custom: read.custom }, label ? { label } : {});
		// new options go after the last one shown, before the hidden ones
		var lastShown = list.map(o => !o.hidden).lastIndexOf(true);
		list.splice(lastShown + 1, 0, option);
	}
	resetOptionForm();
	await saveSnoozeOptions(list);
}
