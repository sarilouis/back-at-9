var closeDelay = 1000, isInEditMode = false, isInDupeMode = false, debounce;
// the popup's rail: the user's sleeping entries, and where the option under the pointer (or keyboard) lands
var snoozedList = [], popRail = null, railTarget = null, previewIconUrl = '../icons/unknown.svg', previewIsGroup = false;
var MODIFIED = ['weekend', 'monday', 'week', 'month'];
var reducedMotion = _ => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

async function init() {
	await WEEK_START_READY;	// "Week starts on" decides where weeks begin
	isInEditMode = getUrlParam('type') && getUrlParam('type') === 'edit';
	isInDupeMode = getUrlParam('type') && getUrlParam('type') === 'clone';
	document.body.classList.toggle('embedded', !!(isInEditMode || isInDupeMode));

	await fetchHourFormat();
	var tabs = await getSnoozedTabs();
	snoozedList = sleeping(tabs && tabs.length ? tabs : []).filter(t => !t.paused && !(isInEditMode && t.id === getUrlParam('tabId')));
	await buildChoices();
	await buildCustomChoice();
	await buildRepeatCustomChoice();

	document.querySelectorAll('.nap-room-btn, .settings').forEach(btn => btn.addEventListener('click', _ => {
		openExtensionTab(btn.dataset.href);
		setTimeout(_ => window.close(), 100);
	}));
	if (getBrowser() === 'firefox') {
		chrome.tabs.onActivated.addListener(_ => setTimeout(_ => window.close(), 50))
		chrome.runtime.onMessage.addListener(msg => {if (msg.closePopup) window.close()});
	}
	if (getBrowser() === 'safari') sendMessage({wakeUp: true});

	closeDelay = await getOptions('closeDelay');
	if (typeof closeDelay !== 'number') closeDelay = 1000;
	document.getElementById('repeat').addEventListener('change', toggleRepeat);

	document.addEventListener('keyup', e => {
		var isOverlayOpen = document.querySelector('.form-overlay').classList.contains('show');
		if (document.body.classList.contains('is-snoozing')) return;
		// typing in the time picker's boxes isn't a shortcut
		var inField = e.target && e.target.nodeName === 'INPUT' && e.target.type !== 'checkbox';
		if (inField) return;
		// 0 to 9 pick the option with that number
		if (e.keyCode >= 48 && e.keyCode <= 57 && !isOverlayOpen) {
			var choices = Array.from(document.querySelectorAll('.choice'));
			var selectedChoice = choices.find(c => c.dataset.key === String(e.keyCode - 48));
			if (!selectedChoice || selectedChoice.classList.contains('disabled')) return;
			choices.forEach(c => c.classList.remove('focused'));
			selectedChoice.focus();
		}
		if ((e.which === 13 || e.which === 32) && !isOverlayOpen) {
			// a choice with keyboard focus snoozes through its own keyup handler; this is for the one under the mouse
			var selectedChoice = document.querySelector('.choice.focused');
			if (!selectedChoice || selectedChoice.classList.contains('disabled') || e.target !== document.body) return;
			selectedChoice.click();
		}
		if (e.keyCode === 67 && !isOverlayOpen) document.querySelector('.custom-choice').click();
		if (e.keyCode === 67 && isOverlayOpen) document.querySelector('.overlay-close-btn').click();
		if (e.keyCode === 27 && isOverlayOpen) document.querySelector('.overlay-close-btn').click();
		if (e.keyCode === 84 && !isOverlayOpen) document.getElementById('tab').click();
		if (e.keyCode === 87 && !isOverlayOpen) document.getElementById('window').click();
		if (e.keyCode === 83 && !isOverlayOpen) document.getElementById('selection').click();
		if (e.keyCode === 82 && e.target.id !== 'repeat') document.getElementById('repeat').click();
		if ((isInEditMode || isInDupeMode) && parent && parent.closeModalOnOutsideClick) parent.closeModalOnOutsideClick(e);
	});
	// the arrows move between the options, then Choose a time and Repeat below them
	document.addEventListener('keydown', e => {
		if (![37, 38, 39, 40].includes(e.which) || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
		if (document.body.classList.contains('is-snoozing') || document.body.classList.contains('custom-open')) return;
		var a = document.activeElement;
		if (a && (a.nodeName === 'SELECT' || a.nodeName === 'INPUT' && a.type !== 'checkbox')) return;
		var next = arrowTarget(a, e.which);
		if (!next) return;
		e.preventDefault();
		document.querySelectorAll('.choice.focused').forEach(c => c.classList.remove('focused'));
		next.focus();
	});
	var kb = document.querySelector('.keyboard');
	['mouseover', 'focus'].forEach(e => kb.addEventListener(e, _ => document.body.classList.add('show-shortcuts')));
	['mouseout', 'blur'].forEach(e => kb.addEventListener(e, _ => document.body.classList.remove('show-shortcuts')));
	if (isInEditMode || isInDupeMode) {
		await initEditMode(isInDupeMode);
	} else {
		await buildTargets();
	}
	if ((isInEditMode || isInDupeMode) && parent && parent.resizePopupIframe) parent.resizePopupIframe();
}

async function initEditMode(isDupe) {
	document.getElementById('what-title').innerText = isDupe ? t('popup_edit_copy') : t('popup_edit_move');
	document.getElementById('targets').classList.add('hidden');
	document.querySelector('.footer').classList.add('hidden');
	var entry = await getSnoozedTabs(getUrlParam('tabId'));
	if (!entry || !entry.id) return buildPopupRail();
	if (entry.repeat) document.getElementById('repeat').click();
	var type = entry.tabs ? (entry.selection ? 'selection' : 'window') : 'tab';
	setPreview(entry.title, entry.tabs ? `../icons/choices/${type}.svg` : (getUrlParam('noImg') ? '../icons/unknown.svg' : getFaviconUrl(entry.url)), !!entry.tabs);
	document.getElementById(type).classList.add('active');
	buildPopupRail();
}

/*	THE ARROW KEYS	*/

// Where an arrow key goes from `from`. The options fill two columns from the top; Choose a time sits under the
// left column and Repeat under the right. Options that can't be picked are skipped. From outside the grid,
// any arrow starts at the first option (or the one under the mouse).
function arrowTarget(from, key) {
	var choices = Array.from(document.querySelectorAll('.section.choices .choice'));
	var rows = Math.ceil(choices.length / 2);
	var repeat = document.getElementById('repeat');
	var cols = [choices.slice(0, rows), choices.slice(rows)];
	while (cols[1].length < rows) cols[1].push(null);
	cols[0].push(document.getElementById('custom'));
	cols[1].push(repeat);
	var off = el => !el || el.classList.contains('disabled') || (el === repeat && repeat.disabled);
	var col = -1, row = -1;
	cols.forEach((c, ci) => c.forEach((el, ri) => {if (el && el === from) {col = ci; row = ri}}));
	if (col < 0) {
		var hovered = document.querySelector('.choice.focused');
		if (hovered && !off(hovered)) return hovered;
		return cols[0].concat(cols[1]).find(el => !off(el));
	}
	var rtl = getComputedStyle(document.body).direction === 'rtl';
	if (key === 38 || key === 40) {
		var step = key === 40 ? 1 : -1;
		for (var r = row + step; r >= 0 && r < cols[col].length; r += step) if (!off(cols[col][r])) return cols[col][r];
		return null;
	}
	// left and right: the same row in the other column, or the nearest one there that can be picked
	var other = cols[(key === 39) !== rtl ? 1 : 0];
	if (other === cols[col]) return null;
	for (var d = 0; d < other.length; d++) {
		if (!off(other[row - d])) return other[row - d];
		if (!off(other[row + d])) return other[row + d];
	}
	return null;
}

/*	WORDS AND TIMES	*/

// "9:00 am" or "21:00"
var timeText = d => HOUR_FORMAT === 24 ? d.format('HH:mm') : d.format(t('popup_fmt_time'));
// a mono time with a small am/pm: <span class="tm">9:00<i>am</i></span>
function fillTime(el, t) {
	if (!t || t === 'startup') return el.replaceChildren();
	if (HOUR_FORMAT === 24) return el.replaceChildren(t.format('HH:mm'));
	el.replaceChildren(t.format('h:mm'), Object.assign(document.createElement('i'), {textContent: t.format('a')}));
}
function dayText(d, long) {
	var now = dayjs();
	if (d.isSame(now, 'd')) return t('popup_today');
	if (long && d.isSame(now.add(1, 'd'), 'd')) return t('popup_tomorrow');
	var year = d.diff(now, 'M') >= 6;
	if (long) return d.format(year ? t('popup_fmt_day_long_year') : t('popup_fmt_day_long'));
	return d.format(year ? t('popup_fmt_day_year') : t('popup_fmt_day'));
}
// "First back Fri 12 Dec @ 9:00 am", on a repeating option
function firstBackText(d) {
	var now = dayjs();
	if (d.isSame(now, 'd')) return t('popup_first_back_today', timeText(d));
	if (d.isSame(now.add(1, 'd'), 'd')) return t('popup_first_back_tomorrow', timeText(d));
	return t('popup_first_back_at', dayText(d, true), timeText(d));
}
// the label on the rail's blue tab
function railLabel(d) {
	if (d === 'startup') return t('popup_next_startup');
	var now = dayjs();
	if (d.isSame(now, 'd')) return t('popup_at_time', timeText(d));
	if (d.startOf('d').diff(now.startOf('d'), 'd') < 7) return t('popup_day_at_time', d.format('ddd'), timeText(d));
	return t('popup_day_at_time', d.format(t('popup_fmt_date')), timeText(d));
}
function fitSelect(select) {
	var d = Object.assign(document.createElement('select'), {className: select.className});
	d.style.cssText = 'visibility:hidden;position:fixed;width:auto';
	d.append(Object.assign(document.createElement('option'), {textContent: select.options[select.selectedIndex].text}));
	select.after(d);
	select.style.width = `${Math.ceil(d.getBoundingClientRect().width)}px`;
	d.remove();
}

/*	THE RAIL	*/

function buildPopupRail() {
	var container = document.getElementById('pop-rail');
	popRail = renderRail(container, {tabs: snoozedList, target: dayjs().valueOf(), label: '', icon: previewIconUrl, counts: false});
	moveRailTarget(popRail, null, '');
	if (railTarget) moveTarget(railTarget);
}
// t: a dayjs time, 'startup', or null to hide the blue tab
function moveTarget(t) {
	railTarget = t;
	if (popRail) moveRailTarget(popRail, t && t !== 'startup' ? t.valueOf() : t, t ? railLabel(t) : '');
}

async function toggleRepeat(e) {
	if (document.querySelector('.repeat-choice.disabled')) return;
	var repeat = e.target.checked;
	document.body.classList.toggle('repeating', repeat);
	var choices = await getChoices();
	for (var [name, o] of Object.entries(choices).filter(([name, o]) => !o.hidden)) {
		var c = document.getElementById(name);
		if (!c) continue;
		var off = (!repeat && !!o.disabled) || (repeat && !!o.repeatDisabled);
		c.classList.toggle('disabled', off);
		c.classList.toggle('always-disabled', off);
		c.classList.toggle('passed', !repeat && !!o.disabled);
		c.classList.toggle('no-repeat', repeat && !!o.repeatDisabled);
		c.tabIndex = off ? -1 : 0;
		c.querySelector('.label .text').innerText = sayLabel(repeat && o.repeatLabel ? o.repeatLabel : o.label, !!o.custom);
		if (MODIFIED.includes(name)) o.time = await getTimeWithModifier(name);
		c._o = o;
		await updateChoiceTime(c, repeat);
	}
	var custom = document.getElementById('custom');
	custom.querySelector('.label').innerText = repeat ? t('popup_choose_schedule') : t('popup_choose_time');
	document.getElementById('overlay-title').innerText = repeat ? t('popup_custom_title_repeat') : t('popup_custom_title');
	document.querySelector('.repeat-container').classList.toggle('hidden', !repeat);
	var focused = document.querySelector('.choice.focused, .choice:focus');
	if (focused && focused._time) moveTarget(focused._time);
}

// the day and time an option shows, and where it lands on the rail. With Repeat on, its first time back.
async function updateChoiceTime(c, repeat = document.getElementById('repeat').checked) {
	var o = c._o, name = c.id, date = c.querySelector('.date'), time = c.querySelector('.time');
	if (o.startUp) {
		c._time = 'startup';
		date.innerText = repeat ? t('popup_every_startup') : t('popup_next_startup');
		return fillTime(time);
	}
	var d = MODIFIED.includes(name) ? await getTimeWithModifier(name) : dayjs(o.time);
	if (repeat && !o.repeatDisabled) {
		var next = await calculateNextSnoozeTime(repeatData(c, d));
		d = next ? dayjs(next) : d;
		date.innerText = dayText(d);
		date.title = firstBackText(d);
	} else if (repeat) {
		date.innerText = t('popup_cant_repeat');
		date.title = '';
	} else {
		date.innerText = dayText(d);
		date.title = '';
	}
	c._time = d;
	fillTime(time, d);
}

/*	WHAT TO SNOOZE	*/

async function buildTargets() {
	var allTabs = await getTabsInWindow();
	if (!allTabs || allTabs.length === 0) return buildPopupRail();
	if (allTabs.length === undefined) allTabs = [allTabs];

	var activeTab = allTabs.find(at => at.active);
	var validTabs = allTabs.filter(t => !isDefault(t) && isValid(t));

	var isActiveTabValid = validTabs.includes(activeTab);
	document.getElementById('tab').classList.toggle('disabled', !isActiveTabValid);
	var isWindowValid = getBrowser() !== 'safari' && (validTabs.length > 1 || validTabs.length === 1 && !isActiveTabValid);
	document.getElementById('window').classList.toggle('disabled', !isWindowValid);
	var isSelectionValid = getBrowser() !== 'safari' && validTabs.length > 1 && activeTab && activeTab.highlighted && validTabs.filter(t => t.highlighted).length > 1;
	document.getElementById('selection').classList.toggle('disabled', !isSelectionValid);

	document.querySelectorAll('.target').forEach(t => {
		t.tabIndex = t.classList.contains('disabled') ? -1 : 0;
		t.setAttribute('aria-disabled', t.classList.contains('disabled'));
	});
	// why Selected can't be picked (not on Safari, which can't snooze several tabs at all)
	if (!isSelectionValid && getBrowser() !== 'safari') document.getElementById('selection').title = t('popup_selection_hint');

	if (getBrowser() !== 'chrome' || true) document.getElementById('group').style.display = 'none';

	if (isSelectionValid) {
		setActiveTarget('selection');
	} else if (isActiveTabValid) {
		setActiveTarget('tab');
	} else if (isWindowValid) {
		setActiveTarget('window');
	} else {
		document.querySelectorAll('.choice, .custom-choice, .repeat-choice, #repeat').forEach(c => {c.classList.add('disabled');c.setAttribute('tabindex','-1')});
		document.getElementById('repeat').disabled = true;
		document.body.classList.add('unsnoozable');
		setPreview(activeTab && activeTab.title || t('popup_this_page'), activeTab && activeTab.favIconUrl || '../icons/unknown.svg', false);
		document.getElementById('pop-note').innerText = t('popup_unsnoozable');
		return buildPopupRail();
	}
	await generatePreview(document.querySelector('.target.active').id, allTabs);
	buildPopupRail();

	document.querySelectorAll('.target').forEach(t => t.addEventListener('click', async e => {
		if (t.classList.contains('disabled') || t.classList.contains('active')) return;
		setActiveTarget(t.id);
		await generatePreview(t.id);
		buildPopupRail();
	}));
}
function setActiveTarget(id) {
	document.querySelectorAll('.target').forEach(s => {
		s.classList.toggle('active', s.id === id);
		s.setAttribute('aria-pressed', s.id === id);
	});
}

// the tab chip in the strip: title and icon
function setPreview(text, icon, isGroup) {
	previewIconUrl = icon;
	previewIsGroup = isGroup;
	var chip = document.getElementById('preview');
	chip.classList.toggle('group', !!isGroup);
	chip.title = text;
	document.getElementById('preview-text').innerText = text;
	var img = document.getElementById('preview-favicon');
	img.onerror = _ => {img.onerror = null; img.src = '../icons/unknown.svg'};
	img.src = icon;
	img.style.setProperty('--i', `url(${icon})`);
}

async function generatePreview(type, allTabs) {
	allTabs = allTabs || await getTabsInWindow();
	if (!allTabs || !allTabs.length) return;
	if (allTabs.length === undefined) allTabs = [allTabs];
	var validTabs = allTabs.filter(t => !isDefault(t) && isValid(t));

	if (type === 'tab') {
		var a = allTabs.find(at => at.active);
		var icon = a.favIconUrl ? a.favIconUrl : (getBrowser() === 'safari' || !a.url ? (a.url ? getFaviconUrl(a.url) : '../icons/unknown.svg') : getFaviconUrl(a.url));
		setPreview(a.title || getBetterUrl(a.url), icon, false);
	} else if (type === 'window') {
		setPreview(getWindowTitle(validTabs), '../icons/choices/window.svg', true);
	} else if (type === 'selection') {
		var selected = validTabs.filter(s => s.highlighted);
		setPreview(getWindowTitle(selected, true), '../icons/choices/selection.svg', true);
	} else {
		setPreview(t('popup_cant_snooze'), '../icons/unknown.svg', false);
	}
}

/*	WHEN	*/

async function buildChoices() {
	var choices = Object.fromEntries(Object.entries(await getChoices()).filter(([name, o]) => !o.hidden));
	var config = await getOptions(['popup']);
	var list = Object.entries(choices);
	// two columns, filled top to bottom: 0–4 on the left, 5–9 on the right
	document.querySelector('.section.choices').style.setProperty('--rows', Math.ceil(list.length / 2));
	var els = list.map(([name, o], i) => {
		var key = Object.assign(document.createElement('span'), {className: 'k', textContent: o.key !== undefined ? o.key : i});
		var selectWrapper = Object.assign(document.createElement('span'), {className: 'select-wrapper'});
		if (MODIFIED.includes(name)) {
			var s = config.popup && config.popup[name] ? config.popup[name] : 'morning';
			var morning = Object.assign(document.createElement('option'), {value: 'morning', innerText: t('popup_morning'), selected: s === 'morning'});
			var evening = Object.assign(document.createElement('option'), {value: 'evening', innerText: t('popup_evening'), selected: s === 'evening'});
			var now = Object.assign(document.createElement('option'), {value: 'now', innerText: t('popup_current_time'), selected: s === 'now'});

			var select = Object.assign(document.createElement('select'), {className: 'mod'});
			select.tabIndex = -1;
			select.setAttribute('aria-label', t('popup_time_of_day'));
			select.addEventListener('change', async e => {
				await savePopupOptions();
				await updateChoiceTime(c);
				if (document.activeElement === c || c.classList.contains('focused')) moveTarget(c._time);
			});
			select.append(morning, evening, now);
			// browsers without field-sizing: fit the drop-down to the option shown
			if (!(window.CSS && CSS.supports('field-sizing', 'content'))) select.addEventListener('change', _ => fitSelect(select));
			selectWrapper.append(select);
		}

		var label = Object.assign(document.createElement('span'), {className: 'label'});
		label.append(Object.assign(document.createElement('span'), {className: 'text', innerText: sayLabel(o.label, !!o.custom)}));
		var date = Object.assign(document.createElement('span'), {className: 'date'});
		date.dataset.passed = t('popup_passed');	// shown by the stylesheet on an option whose time has passed
		var time = Object.assign(document.createElement('span'), {className: 'time tm'});

		var c = document.createElement('div');
		Object.assign(c, {id: name, className: `choice ${o.disabled ? 'disabled always-disabled passed' : ''}`, tabIndex: o.disabled ? -1 : 0});
		c.setAttribute('role', 'button');
		c.dataset.key = key.textContent;
		c.append(key, label, date, selectWrapper, time);
		c._o = o;
		c.setAttribute('data-repeat-id', o.repeat_id);
		// a custom day-and-time option repeats on its own weekday
		if (o.weekday !== undefined) c.setAttribute('data-weekday', o.weekday);
		c.addEventListener('mouseover', _ => {
			if (c.classList.contains('focused')) return;
			c.classList.add('focused');
			if (!c.classList.contains('disabled')) moveTarget(c._time);
		});
		c.addEventListener('mouseout', _ => c.classList.remove('focused'));
		c.addEventListener('focus', _ => moveTarget(c._time));
		if (MODIFIED.includes(name)) c.addEventListener('keydown', e => {
			if (!e || !e.shiftKey || e.which !== 38 && e.which !== 40) return;
			e.preventDefault();
			var options = select.querySelectorAll('option');
			var current = Array.from(options).findIndex(o => o.selected);
			if (e.which === 38 && current > 0) options[current - 1].selected = true;
			if (e.which === 40 && current < options.length - 1) options[current + 1].selected = true;
			select.dispatchEvent(new Event('change'));
		})
		c.onclick = e => {if (!['OPTION', 'SELECT'].includes(e.target.nodeName) && !c.classList.contains('disabled')) snooze(o.startUp ? 'startup' : o.time, c)}
		c.onkeyup = e => {if ((e.which === 13 || e.which === 32) && !c.classList.contains('disabled')) snooze(o.startUp ? 'startup' : o.time, c)}
		return c
	});
	document.querySelector('.section.choices').append(...els);
	if (!(window.CSS && CSS.supports('field-sizing', 'content'))) document.querySelectorAll('.choice select.mod').forEach(fitSelect);
	for (var c of els) await updateChoiceTime(c, false);
}

// flatpickr's words. English is flatpickr's own; other languages take Day.js's names (from the browser) and our messages.
function pickerLocale(firstDayOfWeek = 0) {
	var l = {firstDayOfWeek};
	if (/^en\b/i.test(LOCALE)) return l;
	var day = i => dayjs('2023-01-01').add(i, 'd'), month = i => dayjs('2023-01-15').month(i), seven = [...Array(7).keys()], twelve = [...Array(12).keys()];
	return Object.assign(l, {
		weekdays: {shorthand: seven.map(i => day(i).format('ddd')), longhand: seven.map(i => day(i).format('dddd'))},
		months: {shorthand: twelve.map(i => month(i).format('MMM')), longhand: twelve.map(i => month(i).format('MMMM'))},
		amPM: [dayjs('2023-01-01 09:00').format('A'), dayjs('2023-01-01 21:00').format('A')],
		scrollTitle: t('popup_picker_scroll'),
		toggleTitle: t('popup_picker_toggle'),
		yearAriaLabel: t('popup_picker_year'),
		monthAriaLabel: t('popup_picker_month'),
		hourAriaLabel: t('popup_picker_hour'),
		minuteAriaLabel: t('popup_picker_minute'),
	});
}

// The time choices under each panel's clock: Same time as now, your morning and evening, and 2 pm (as [hour, minute])
async function choiceTimesFor(same) {
	var o = upgradeSettings(await getOptions(['morning', 'evening'])) || {};
	return {same: [same.hour(), same.minute()], morning: o.morning || DEFAULT_OPTIONS.morning, afternoon: [14, 0], evening: o.evening || DEFAULT_OPTIONS.evening};
}
// Show each choice's time, mark the one the clock shows, and, for a one-off time on `day`, grey out those already past
function markTimeChoices(wrap, times, picked, day) {
	var now = dayjs();
	wrap.querySelectorAll('.time-choice').forEach(c => {
		var [h, m] = times[c.dataset.value], at = (day || now).startOf('d').hour(h).minute(m);
		fillTime(c.querySelector('.tm'), at);
		c.title = c.firstChild.textContent;
		c.classList.toggle('active', picked.hour() === h && picked.minute() === m);
		c.setAttribute('aria-pressed', c.classList.contains('active'));
		c.disabled = !!day && at <= now;
	});
}
function onTimeChoice(wrap, times, time, validate) {
	wrap.querySelectorAll('.time-choice').forEach(c => c.addEventListener('click', _ => {
		var [h, m] = times[c.dataset.value];
		time.setDate(dayjs().hour(h).minute(m).format('HH:mm'));
		validate();
	}));
}

// how many days an arrow key moves in a calendar; nothing for any other key
function dayStep(e) {
	var rtl = getComputedStyle(e.target).direction === 'rtl';
	return {37: rtl ? 1 : -1, 39: rtl ? -1 : 1, 38: -7, 40: 7}[e.which];
}

async function buildRepeatCustomChoice() {
	var date = flatpickr('#monthly', {
		inline: true,
		mode: 'multiple',
		minDate: '2020-03-01',
		maxDate: '2020-03-31',
		locale: pickerLocale(),
		onChange: validate,
		onValueUpdate: validate
	});
	var time = flatpickr('#repeat-time', {
		inline: true,
		enableTime: true,
		noCalendar: true,
		time_24hr: HOUR_FORMAT && HOUR_FORMAT === 24,
		defaultDate: dayjs().format('HH:mm'),
		locale: pickerLocale(),
		onChange: validate,
		onValueUpdate: validate
	});
	// the days' names in the UI language: Sunday is 0
	var dayNames = [...Array(7).keys()].map(i => dayjs('2023-01-01').add(i, 'd'));
	var firstDayOfWeek = await getOptions('weekStart') || 0;
	var choiceTimes = await choiceTimesFor(dayjs()), timeWrap = document.querySelector('.repeat-time-wrapper');
	dayNames.slice(firstDayOfWeek).concat(dayNames.slice(0, firstDayOfWeek)).forEach(day => {
		var span = Object.assign(document.createElement('span'), {innerText: day.format('dddd'), tabIndex: 0});
		span.setAttribute('data-value', day.day());
		span.setAttribute('role', 'checkbox');
		span.setAttribute('aria-checked', 'false');
		var toggle = _ => {
			span.classList.toggle('active');
			span.setAttribute('aria-checked', span.classList.contains('active'));
			validate();
		}
		span.addEventListener('click', toggle);
		span.addEventListener('keydown', e => {if (e.which === 32) {e.preventDefault(); toggle()}});	// Enter snoozes
		document.querySelector('.repeat-week-wrapper div').append(wrapInDiv({className: 'day-choice'}, span));
	});

	// The month's days have no keys of their own. Tab reaches one day, the arrows move from it, Space ticks it, and Enter
	// snoozes (the panel's own handler), ticking the day first if none is.
	var monthWrap = document.querySelector('.repeat-month-wrapper'), focusDay = dayjs().date();
	var monthDays = _ => Array.from(monthWrap.querySelectorAll('.f-day:not(.f-disabled)'));
	// the calendar redraws its days on each pick, so this runs again after every one
	var markFocusDay = _ => monthDays().forEach(d => {d.tabIndex = d.dateObj.getDate() === focusDay ? 0 : -1});
	var goToDay = n => {
		focusDay = n;
		markFocusDay();
		var day = monthDays().find(d => d.dateObj.getDate() === n);
		if (day) day.focus();
	}
	monthWrap.addEventListener('keydown', e => {
		if (!e.target.classList.contains('f-day')) return;
		var n = e.target.dateObj.getDate(), step = dayStep(e);
		if (step) {
			e.preventDefault();
			if (n + step >= 1 && n + step <= 31) goToDay(n + step);
			return;
		}
		var isSpace = e.which === 32;
		if (isSpace) e.preventDefault();
		if (e.repeat || !isSpace && (e.key !== 'Enter' || date.selectedDates.length)) return;
		var ticked = date.selectedDates.map(d => dayjs(d).date());
		ticked = ticked.includes(n) ? ticked.filter(d => d !== n) : ticked.concat(n);
		date.setDate(ticked.map(d => `2020-03-${String(d).padStart(2, '0')}`));
		goToDay(n);
		validate();
	});

	var validate = async _ => {
		await new Promise(r => setTimeout(r, 50));
		markFocusDay();
		var isValid = false, isWeekly = document.querySelector('.repeat-interval.active').getAttribute('data-type') === 'weekly';
		document.querySelector('.date-display').innerText = isWeekly ? t('popup_pick_days') : t('popup_pick_dates');
		fillTime(document.querySelector('.time-display'), dayjs(time.selectedDates));
		document.querySelector('.submit-btn').classList.toggle('disabled', true);
		document.getElementById('next-wakeup').innerText = '–';
		if (isWeekly) {
			var days = Array.from(document.querySelectorAll('.day-choice span.active')).map(s => parseInt(s.getAttribute('data-value')));
			if (days.length) {
				document.querySelector('.date-display').innerText = days.length <= 2 ? t('popup_days_every_week', days.map(d => dayNames[d].format('ddd')).join(', ')) : tn('popup_n_days_every_week', days.length);
				isValid = true;
			}
		} else if (date.selectedDates.length) {
			var dates = date.selectedDates, isValid = true;
			document.querySelector('.date-display').innerText = dates.length === 1 ? t('popup_date_every_month', getOrdinal(dayjs(dates[0]).format('D'))) : tn('popup_n_days_every_month', dates.length);
		}
		markTimeChoices(timeWrap, choiceTimes, dayjs(time.selectedDates));
		if (isValid) {
			var data = {type: 'custom', time: [dayjs(time.selectedDates).hour(), dayjs(time.selectedDates).minute()]};
			if (document.querySelector('.repeat-interval.active').getAttribute('data-type') === 'weekly') {
				data.weekly = Array.from(document.querySelectorAll('.day-choice span.active')).map(d => parseInt(d.getAttribute('data-value'))).sort(desc);
			} else {
				data.monthly = document.getElementById('monthly')._flatpickr.selectedDates.map(d => dayjs(d).date()).sort(desc);
			}
			var wakeUpTime = await calculateNextSnoozeTime(data);
			if (wakeUpTime) {
				var w = dayjs(wakeUpTime);
				document.getElementById('next-wakeup').innerText = t('popup_day_at_time', dayText(w), timeText(w));
				if (document.querySelector('.form-overlay.show')) moveTarget(w);
			}
			document.querySelector('.submit-btn').classList.toggle('disabled', false);
		}
	}

	if (document.querySelector('.repeat-time-wrapper .f-am-pm')) document.querySelector('.repeat-time-wrapper .f-am-pm').addEventListener('click', validate);
	clockInTabOrder(timeWrap);

	document.querySelector('.repeat-month-wrapper .f-days').addEventListener('click', validate);
	document.querySelectorAll('.repeat-time-wrapper input').forEach(i => {
		i.addEventListener('blur', validate);
		i.addEventListener('increment', validate);
		i.addEventListener('keyup', e => {if (e.which && (e.which === 38 || e.which === 40)) validate()});
	});
	onTimeChoice(timeWrap, choiceTimes, time, validate);

	document.getElementById('repeat').addEventListener('change', e => {if (e.target.checked) validate()});
	document.querySelectorAll('.repeat-interval').forEach(ri => ri.addEventListener('click', e => {
		var btn = e.currentTarget;
		if (btn.classList.contains('active')) return;

		document.querySelectorAll('.repeat-interval').forEach(rs => {rs.classList.remove('active'); rs.setAttribute('aria-pressed', 'false')});
		btn.classList.add('active');
		btn.setAttribute('aria-pressed', 'true');

		document.querySelectorAll('.repeat-section > div.r-section').forEach(rdw => rdw.classList.add('hidden'));
		if (btn.getAttribute('data-type') == 'weekly') document.querySelector('.repeat-week-wrapper').classList.remove('hidden');
		if (btn.getAttribute('data-type') == 'monthly') {
			document.querySelector('.repeat-month-wrapper').classList.remove('hidden');
			var m = document.querySelector('.repeat-month-wrapper'), days = Array.from(m.querySelectorAll('.dayContainer .f-day:not(.f-disabled):not(.nextMonthDay)'));
			var bounds = days.map(d => d.getBoundingClientRect()).map((b, i) => ({index: i, left: b.left, right: b.right, top: b.top, bottom: b.bottom}));
			var func = (x, y) => {
				bounds.filter(b => b.left <= x && x <= b.right && b.top <= y && y <= b.bottom).forEach(b => {
					date.setDate([...new Set(date.selectedDates.map(d => dayjs(d).format('YYYY-MM-DD')).concat(`2020-03-${days[b.index].innerText}`))])
				});
				validate();
			}
			var selectMultipleDates = e => {
				clearTimeout(debounce);
				debounce = setTimeout(_ => func(e.clientX, e.clientY), 15);
			}
			m.addEventListener('mousedown', e => {e.preventDefault(); m.addEventListener('mouseover', selectMultipleDates)});
			m.addEventListener('mouseup', e => {e.preventDefault(); m.removeEventListener('mouseover', selectMultipleDates)});
			m.addEventListener('mouseleave', e => {m.removeEventListener('mouseover', selectMultipleDates)});
		}
		validate();
	}));
	document.querySelector('.repeat-interval.active').setAttribute('aria-pressed', 'true');
}

async function buildCustomChoice() {
	var firstDayOfWeek = await getOptions('weekStart') || 0;
	// it opens on exactly 24 hours from now, so Snooze works straight away
	var start = dayjs().add(1, 'd');
	var choiceTimes = await choiceTimesFor(start), timeWrap = document.querySelector('.time-wrapper');
	var date = flatpickr('#date', {
		inline: true,
		defaultDate: start.format('YYYY-MM-DD'),
		minDate: dayjs().format('YYYY-MM-DD'),
		locale: pickerLocale(firstDayOfWeek)
	});
	var time = flatpickr('#time', {
		inline: true,
		enableTime: true,
		noCalendar: true,
		time_24hr: HOUR_FORMAT && HOUR_FORMAT === 24,
		defaultDate: start.format('HH:mm'),
		locale: pickerLocale(),
		onChange: validate,
		onValueUpdate: validate
	});

	var getDateTime = _ => {
		return dayjs(dayjs(date.selectedDates).format('YYYY-MM-DD') + dayjs(time.selectedDates).format('HH:mm'))
	};

	// a time in the past moves up to now
	var toNow = _ => {
		var now = dayjs();
		time.setDate(now.format('HH:mm'));
		date.setDate(now.format('YYYY-MM-DD'));
	}

	var validate = async _ => {
		await new Promise(r => setTimeout(r, 50));
		var now = dayjs();
		if (getDateTime() < now) toNow()
		markTimeChoices(timeWrap, choiceTimes, dayjs(time.selectedDates), dayjs(date.selectedDates));
		document.querySelectorAll('.nudge').forEach(n => n.disabled = getDateTime().add(+n.dataset.value, 'm') <= now);
		// the chosen day is the calendar's one stop in the Tab order; the arrow keys move from it
		document.querySelectorAll('.date-wrapper .f-day').forEach(d => d.tabIndex = d.classList.contains('selected') ? 0 : -1);
		time.set('minTime', getDateTime().isSame(now, 'd') ? now.format('HH:mm') : null);
		if (document.getElementById('repeat').checked) return getDateTime() > now;
		document.querySelector('.date-display').innerText = dayText(dayjs(date.selectedDates));
		fillTime(document.querySelector('.time-display'), dayjs(time.selectedDates));
		document.querySelector('.submit-btn').classList.toggle('disabled', getDateTime() <= now);
		if (document.querySelector('.form-overlay.show')) moveTarget(getDateTime());
		return getDateTime() > now;
	}

	var submitButton = Object.assign(document.createElement('button'), {
		type: 'button',
		className: 'submit-btn btn primary disabled',
		innerText: t('popup_snooze'),
		onclick: async e => {
			e.stopPropagation();
			if (e.currentTarget.classList.contains('disabled')) return;
			if (!document.getElementById('repeat').checked && !(await validate())) return;
			snooze(getDateTime(), customChoice)
		}
	});

	var open = _ => {
		if (customChoice.classList.contains('disabled') || customChoice.classList.contains('focused')) return;
		customChoice.classList.add('focused');
		document.body.classList.add('custom-open');
		document.querySelectorAll('.choice').forEach(c => {c.classList.add('disabled');c.setAttribute('tabindex','-1')});
		document.querySelector('.form-overlay').classList.add('show');
		document.querySelector('.keyboard').classList.remove('show');
		validate();
		// the hour, ready to type over; Tab goes on to the minutes and am/pm
		var hour = document.querySelector('.time-wrapper .f-hour');
		if (document.getElementById('repeat').checked) document.querySelector('.repeat-interval.active').focus();
		else if (hour) { hour.focus(); hour.select(); }
	}
	var icon = Object.assign(document.createElement('i'), {className: 'ic'});
	icon.style.setProperty('--i', 'url(../icons/choices/custom.svg)');
	var label = Object.assign(document.createElement('span'), {className: 'label', innerText: t('popup_choose_time')});
	var kbd = Object.assign(document.createElement('span'), {className: 'kbd', textContent: 'C'});
	var display = wrapInDiv('display', Object.assign(document.createElement('span'), {className: 'date-display'}), Object.assign(document.createElement('span'), {className: 'time-display tm'}));
	var customChoice = wrapInDiv({
		id: 'custom',
		classList: 'custom-choice',
		tabIndex: 0,
		onclick: open,
		onkeydown: e => {
			if (!e || e.target !== customChoice || e.which !== 13 && e.which !== 32) return;
			e.preventDefault();
			open();
		}
	}, icon, label, kbd, wrapInDiv('custom-info', display, submitButton));
	customChoice.setAttribute('role', 'button');
	document.querySelector('.section.special-choices').prepend(customChoice);
	// with Repeat on, First back sits right above the button
	var info = customChoice.querySelector('.custom-info');
	info.prepend(document.querySelector('.repeat-time-wrapper .next'));
	document.querySelector('.form-overlay').append(wrapInDiv('overlay-foot', info));
	customChoice.setAttribute('data-repeat-id', 'custom');
	customChoice.addEventListener('mouseover', _ => customChoice.classList.add('really-focused'))
	customChoice.addEventListener('mouseout', _ => customChoice.classList.remove('really-focused'))

	// attach listeners
	document.querySelector('.overlay-close-btn').addEventListener('click', e => {
		e.stopPropagation();
		customChoice.classList.remove('focused');
		document.body.classList.remove('custom-open');
		document.querySelectorAll('.choice').forEach(c => {
			var off = c.classList.contains('always-disabled');
			c.classList.toggle('disabled', off);
			c.setAttribute('tabindex', off ? '-1' : '0');
		});
		document.querySelector('.form-overlay').classList.remove('show');
		document.querySelector('.keyboard').classList.add('show');
		customChoice.focus();
	})
	onTimeChoice(timeWrap, choiceTimes, time, validate);
	if (document.querySelector('.time-wrapper .f-am-pm')) document.querySelector('.time-wrapper .f-am-pm').addEventListener('click', validate);
	clockInTabOrder(timeWrap);
	// +5 min, −1 hr, +1 day: move the chosen date and time together, so an hour past midnight is the next day
	document.querySelectorAll('.nudge').forEach(n => n.addEventListener('click', _ => {
		if (n.disabled) return;
		var next = getDateTime().add(+n.dataset.value, 'm');
		date.setDate(next.format('YYYY-MM-DD'));
		time.setDate(next.format('HH:mm'));
		validate();
	}));


	document.querySelector('.date-wrapper .f-days').addEventListener('click', e => {if (e.target.classList.contains('f-day')) validate()});
	document.querySelector('.date-wrapper .f-days').addEventListener('keyup', e => {if (e.which === 13 && e.target.classList.contains('f-day')) validate()});
	document.querySelectorAll('.time-wrapper input').forEach(i => {
		i.addEventListener('blur', validate);
		i.addEventListener('increment', validate);
		i.addEventListener('keyup', e => {if (e.which && (e.which === 38 || e.which === 40)) validate()});
	});

	document.getElementById('repeat').addEventListener('change', e => {if (!e.target.checked) validate()});
	validate();

	// Enter snoozes from anywhere in the panel. The panel's own buttons (close, the time choices, the nudges, Weekly and
	// Monthly) keep Enter for themselves. In the clock, Enter takes the typed time first. Space still ticks days and
	// presses buttons.
	document.querySelector('.form-overlay').addEventListener('keydown', e => {
		var el = e.target;
		// the calendar has no keys of its own: the arrows pick the day before or after, or a week away
		var step = dayStep(e);
		if (step && el.classList && el.classList.contains('f-day') && el.closest('.date-wrapper')) {
			e.preventDefault();
			var next = dayjs(date.selectedDates[0] || el.dateObj).add(step, 'd');
			if (next.isBefore(dayjs(), 'd')) return;
			date.setDate(next.toDate());
			validate();
			var picked = document.querySelector('.date-wrapper .f-day.selected');
			if (picked) picked.focus();
			return;
		}
		if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
		if (el.closest && el.closest('button')) return;
		if (el.nodeName === 'INPUT') {
			e.preventDefault();
			el.blur();
		}
		setTimeout(_ => submitButton.click(), 150);
	});
}

// The picker leaves its hour, minute and am/pm out of the Tab order. Put them back, and let am/pm be changed
// from the keyboard: Space, the up and down arrows, or a or p. (Clicking am/pm is what changes it, and checks the time.)
function clockInTabOrder(wrap) {
	if (!wrap) return;
	wrap.querySelectorAll('.f-hour, .f-minute').forEach(i => {
		i.tabIndex = 0;
		i.addEventListener('focus', _ => i.select());
	});
	var amPM = wrap.querySelector('.f-am-pm');
	if (!amPM) return;
	amPM.tabIndex = 0;
	amPM.setAttribute('role', 'button');
	amPM.addEventListener('keydown', e => {
		var arrow = e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown';
		var letter = (e.key || '').toLowerCase(), shown = amPM.textContent.trim().toLowerCase();
		if (arrow) e.preventDefault();
		if (arrow || ((letter === 'a' || letter === 'p') && shown[0] !== letter)) amPM.click();
	});
}

/*	SNOOZING	*/

async function modify(time, choice) {
	if (parent && parent.deleteTabFromDiv) parent.deleteTabFromDiv(getUrlParam('tabId'));
	var response = await editSnoozed(getUrlParam('tabId'), time, isInDupeMode);
	if (!response.edited && !response.duped) return;
	await displayPreviewAnimation(choice, time, response.duped ? t('popup_done_copied') : t('popup_done_moved'));
	if (parent && parent.closePopupModal) setTimeout(_ => parent.closePopupModal(), closeDelay);
}

// what a repeating snooze is saved as, for an option and its time
function repeatData(choice, time) {
	var data = {type: choice.getAttribute('data-repeat-id')};
	data.time = data.type === 'startup' ? [0, 0] : [time.hour(), time.minute()];
	if (data.type === 'daily') data.time = [dayjs().hour(), dayjs().minute()];
	if (data.type === 'weekends') data.weekly = [6];
	if (data.type === 'mondays') data.weekly = [1];
	if (data.type === 'weekly') data.weekly = [choice.hasAttribute('data-weekday') ? parseInt(choice.getAttribute('data-weekday')) : dayjs().day()];
	if (data.type === 'monthly') data.monthly = [dayjs().date()];
	if (data.type === 'custom') {
		var pickr = dayjs(document.getElementById('repeat-time')._flatpickr.selectedDates);
		data.time = [pickr.hour(), pickr.minute()];
		if (document.querySelector('.repeat-interval.active').getAttribute('data-type') === 'weekly') {
			data.weekly = Array.from(document.querySelectorAll('.day-choice span.active')).map(d => parseInt(d.getAttribute('data-value'))).sort(desc);
		}
		if (document.querySelector('.repeat-interval.active').getAttribute('data-type') === 'monthly') {
			data.monthly = document.getElementById('monthly')._flatpickr.selectedDates.map(d => dayjs(d).date()).sort(desc);
		}
	}
	return data;
}

async function snooze(time, choice) {
	if (document.body.classList.contains('is-snoozing')) return;
	time = MODIFIED.includes(choice.id) ? await getTimeWithModifier(choice.id) : time;
	var response, target = document.querySelector('.target.active');
	if (!target || !['tab', 'window', 'selection', 'group'].includes(target.id)) return;

	if (document.getElementById('repeat').checked) {
		var data = repeatData(choice, time);
		var next = await calculateNextSnoozeTime(data);
		var shown = data.type === 'startup' ? 'startup' : (next ? dayjs(next) : time);
		if ((isInEditMode || isInDupeMode) && getUrlParam('tabId')) {
			if (parent && parent.deleteTabFromDiv) parent.deleteTabFromDiv(getUrlParam('tabId'));
			response = await editRecurringSnoozed(getUrlParam('tabId'), data, isInDupeMode);
			if (!response.edited && !response.duped) return;
			await displayPreviewAnimation(choice, shown, response.duped ? t('popup_done_copied') : t('popup_done_moved'), repeatLabelFor(choice));
			if (parent && parent.closePopupModal) setTimeout(_ => parent.closePopupModal(), closeDelay);
			return;
		}
		response = await snoozeRecurring(target.id, data);
		time = shown;
	} else if ((isInEditMode || isInDupeMode) && getUrlParam('tabId')) {
		return modify(time, choice);
	} else if (target.id === 'tab') {
		response = await snoozeTab(time);
	} else if (target.id === 'window') {
		response = await snoozeWindow(time);
	} else if (target.id === 'selection') {
		response = await snoozeWindow(time, true);
	}
	if (!response || (!response.tabId && !response.windowId)) return;
	await sendMessage(Object.assign(response, {close: true, delay: closeDelay}));
	var closing = response.windowId ? t('popup_closing_window') : Array.isArray(response.tabId) && response.tabId.length > 1 ? tn('popup_closing_tabs', response.tabId.length) : t('popup_closing_tab');
	await displayPreviewAnimation(choice, time, t('popup_done_snoozed'), document.getElementById('repeat').checked ? repeatLabelFor(choice) : '', closing);
}
var repeatLabelFor = choice => choice.id === 'custom' ? document.querySelector('.date-display').innerText : choice.querySelector('.label .text').innerText;

// The moment after choosing: the tab and when it's back, while the tab lifts off the strip, travels along the rail and lands.
async function displayPreviewAnimation(choice, time, verb = t('popup_done_snoozed'), repeatText = '', closing = '') {
	document.body.style.pointerEvents = 'none';
	document.body.classList.add('is-snoozing');
	choice.classList.add('focused');
	var when = time === 'startup' || !time ? 'startup' : dayjs(time);
	var delay = Math.max(closeDelay || 0, 1);

	document.getElementById('done-verb').innerText = verb;
	document.getElementById('done-title').innerText = document.getElementById('preview-text').innerText;
	var doneChip = document.querySelector('.pop-done .chip');
	doneChip.classList.toggle('group', previewIsGroup);
	var doneIcon = document.getElementById('done-favicon');
	doneIcon.onerror = _ => {doneIcon.onerror = null; doneIcon.src = '../icons/unknown.svg'};
	doneIcon.src = previewIconUrl;
	doneIcon.style.setProperty('--i', `url(${previewIconUrl})`);
	document.getElementById('done-day').innerText = repeatText ? repeatText : when === 'startup' ? t('popup_done_startup', getBrowserName()) : dayText(when, true);
	var big = document.getElementById('done-time');
	fillTime(big, when);
	big.classList.toggle('hidden', when === 'startup');
	if (repeatText && when !== 'startup') document.getElementById('done-day').innerText = when.isSame(dayjs(), 'd') ? t('popup_done_repeat_today', repeatText) : t('popup_done_repeat_first', repeatText, dayText(when));
	document.getElementById('done-close').innerText = isInEditMode || isInDupeMode ? t('popup_back_to_list') : closing || t('popup_closing_tab');

	var done = document.getElementById('pop-done');
	done.hidden = false;
	var rail = renderRail(document.getElementById('done-rail'), {tabs: snoozedList, target: when === 'startup' ? 'startup' : when.valueOf(), label: railLabel(when), icon: previewIconUrl, compact: false, counts: false});
	done.animate([{opacity: 0}, {opacity: 1}], {duration: Math.min(200, delay / 3), easing: 'ease-out', fill: 'both'});
	document.querySelector('.pop-done .bar i').animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: delay, easing: 'linear', fill: 'both'});

	var tg = rail.querySelector('.rail-target');
	if (reducedMotion() || delay < 400 || !tg || !tg.animate) return;

	// lift -> travel along the rail -> land with a small squish
	var box = done.getBoundingClientRect(), from = doneIcon.getBoundingClientRect(), railBox = rail.getBoundingClientRect();
	var line = rail.querySelector('.rail-line').getBoundingClientRect();
	var to = tg.getBoundingClientRect();
	var flyer = Object.assign(document.createElement('div'), {className: 'flyer'});
	var fi = Object.assign(document.createElement('img'), {src: doneIcon.src, alt: ''});
	fi.onerror = _ => {fi.onerror = null; fi.src = '../icons/unknown.svg'};
	flyer.append(fi);
	done.append(flyer);
	var W = 26, H = 20;
	var at = (x, y, extra = '') => `translate(${(x - box.left - W / 2).toFixed(1)}px, ${(y - box.top - H).toFixed(1)}px) ${extra}`;
	var startX = from.left + from.width / 2, startY = from.bottom + 2, lineY = line.top;
	var motion = Math.min(900, delay * .7);
	tg.style.opacity = 0;
	var anim = flyer.animate([
		{transform: at(startX, startY, 'scale(1)'), offset: 0, easing: 'cubic-bezier(.2,.8,.2,1)'},
		{transform: at(startX, startY - 12, 'scale(1.08)'), offset: .18, easing: 'cubic-bezier(.55,0,.8,.2)'},
		{transform: at(railBox.left + 6, lineY, 'scale(1)'), offset: .45, easing: 'cubic-bezier(.2,.8,.2,1)'},
		{transform: at(to.left, lineY, 'scale(1)'), offset: .84, easing: 'ease-out'},
		{transform: at(to.left, lineY, 'scale(1.22, .78)'), offset: .92, easing: 'ease-out'},
		{transform: at(to.left, lineY, 'scale(1)'), offset: 1}
	], {duration: motion, delay: Math.min(120, delay / 8), fill: 'both'});
	var landed = false, land = _ => {
		if (landed) return;
		landed = true;
		flyer.remove();
		tg.style.opacity = '';
		tg.querySelector('.rail-target-flag').animate([
			{transform: 'scale(1.12, .86)', transformOrigin: '10px 100%'},
			{transform: 'scale(1)', transformOrigin: '10px 100%'}
		], {duration: 160, easing: 'ease-out'});
	};
	anim.onfinish = land;
	// in case frames stop (a hidden popup), still end with the tab on the rail
	setTimeout(land, motion + Math.min(120, delay / 8) + 80);
}

async function savePopupOptions() {
	var o = await getOptions();
	// a hidden option has no drop-down here, so it keeps its saved choice
	o.popup = Object.assign({}, o.popup);
	MODIFIED.forEach(name => {
		var select = document.querySelector(`#${name} select`);
		if (select) o.popup[name] = select.value;
	});
	await saveOptions(o);
}

window.onload = init
