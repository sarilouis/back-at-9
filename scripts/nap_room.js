const TIME_GROUPS = ['Recurring', 'Next Startup', 'Today', 'Tomorrow', 'This Week', 'Next Week', 'Later', 'History'];
var HISTORY = -1, CACHED_TABS = [], ticktock, observer, SEARCH_INDEX = new WeakMap(), SEARCH_QUERY = '', FILTER = {type: null, site: null};
async function init() {
	document.querySelector('.settings').onkeyup = e => {if (e.keyCode === 13) openExtensionTab('/html/settings.html')}
	document.querySelector('.settings').addEventListener('click', _ => openExtensionTab('/html/settings.html'), {once:true})
	showIconOnScroll();
	setupClock();

	observer = lozad();

	chrome.storage.onChanged.addListener(async changes => {
		if (changes.snoozed) {
			CACHED_TABS = changes.snoozed.newValue;
			updateTabs();
		}
	});

	chrome.runtime.onMessage.addListener(async msg => {
		if (msg.updateDash) {
			CACHED_TABS = await getSnoozedTabs();
			updateTabs();
		}
	});
	document.addEventListener('visibilitychange', _ => {SEARCH_INDEX = new WeakMap(); setupClock(); updateTabs()});
	await fetchHourFormat();
	var search = document.getElementById('search'), searchTimer;
	search.addEventListener('input', _ => {
		var searching = search.value.trim().length > 0;
		search.parentElement.classList.toggle('searching', searching);
		// wait for a short pause in typing; clearing the box applies at once
		clearTimeout(searchTimer);
		searchTimer = setTimeout(_ => performSearch(search.value), searching ? 120 : 0);
	});
	setUpSearchKeys(search);
	setUpFilters();

	CACHED_TABS = await getSnoozedTabs();
	HISTORY = await getOptions('history');



	buildTimeGroups();
	await initializeExpandos();
	observer.observe();

	if (getBrowser() === 'safari') sendMessage({wakeUp: true});
	checkForUpdates();
}

function setupClock() {
	if (ticktock) clearTimeout(ticktock);
	var NOW = dayjs();
	var currentSecond = parseInt(NOW.second());
	var currentMin = parseInt(NOW.minute());
	var currentHour = parseInt(NOW.hour());
	var rotate = num => `rotate(${num}deg)`;

	document.querySelector('.second').style.transform = rotate(currentSecond * 6);
	document.querySelector('.minute').style.transform = rotate(currentMin * 6);
	document.querySelector('.hour').style.transform = rotate(180 + ((currentHour % 12) * 30));

	moveSecondHand = _ => {
		clearTimeout(ticktock);
		document.querySelector('.second').style.transform = rotate((++currentSecond) * 6);
		if (currentSecond % 60 === 0) document.querySelector('.minute').style.transform = rotate((++currentMin) * 6);
		if (currentMin % 60 === 0 && currentSecond % 60 === 0) document.querySelector('.hour').style.transform = rotate(180 + (((++currentHour) % 12) * 30));
		ticktock = setTimeout(moveSecondHand, 1000)
	}
	ticktock = setTimeout(moveSecondHand, 1000);
}

function updateTabs() {
	var cachedTabIds = CACHED_TABS.map(ct => ct.id);
	var allTabIds = Array.from(document.querySelectorAll('.tab') ?? []).map(at => at.id);

	// if (allTabIds.filter(at => !cachedTabIds.includes(at)).length === 0) return;
	allTabIds.filter(at => !cachedTabIds.includes(at)).forEach(t => document.getElementById(t).remove());

	// add any remaining tabs from cache
	cachedTabIds.forEach(tid => {
		var t = CACHED_TABS.find(ct => ct.id === tid)

		if (document.getElementById(tid)) {
			if (!document.getElementById(tid).closest(`#${getTimeGroup(t)}`)) insertIntoCorrectPosition(t, true)
			// same group, but it may have changed (a recurring tab woke up and got its next wake-up time)
			else if (!t.opened) buildTabActions(t, document.getElementById(tid))
		} else {
			insertIntoCorrectPosition(t)
		}
	});
	if (isFiltering()) performSearch();
	updateTimeGroups();
	observer.observe();
}
function insertIntoCorrectPosition(t, alreadyExists = false) {
	var tab = alreadyExists ? document.getElementById(t.id) : buildTab(t);
	var allTabs, index = 0, group = document.getElementById(getTimeGroup(t));
	if (t && group) allTabs = group.querySelectorAll('.tab');
	if (allTabs && allTabs.length > 0) {
		Array.from(allTabs).map(s => CACHED_TABS.find(ct => ct.id === s.id)).forEach(s => {
			if (!t.opened && dayjs(t.wakeUpTime).isAfter(s.wakeUpTime) || t.wakeUpTime === s.wakeUpTime) index++;
			if (t.opened && dayjs(t.opened).isBefore(s.opened)) index++;
		});
		group.insertBefore(tab, Array.from(allTabs)[index]);
	} else {
		try {group.append(tab)}catch(e){}
	}
	buildTabActions(t, tab)
}

function buildTimeGroups() {
	var container = document.getElementById('time-container');
	var colorList = gradientSteps('#F3B845', '#DF4E76', TIME_GROUPS.length - 1);
	colorList.push('');
	TIME_GROUPS.forEach((t, i) => {
		var tID = t.replace(/ /g,'_').toLowerCase();
		var timeGroup = Object.assign(document.createElement('div'), {className: 'time-group', id: tID});
		var header = Object.assign(document.createElement('div'), {className: 'flex time-header'});
		var expando = Object.assign(document.createElement('img'), {className: 'expanded', src: '../icons/collapse.svg'});
		var name = Object.assign(document.createElement('h2'), {className: 'time-name', innerText: t, style: `border-color:${colorList[i]}`});
		var timeAction = Object.assign(document.createElement('div'), {
			className: `time-action`,
			tabIndex: 0,
			innerText: tID === 'history' ? 'clear history' : 'wake up all'
		});
		timeAction.onclick = async _ => {
			var ids = Array.from(document.querySelectorAll(`#${tID} .tab:not(.hidden)`)).map(t =>t.id);
			tID === 'history' ? await removeTabsFromHistory(ids) : await wakeUpTabsAbruptly(ids);
		}
		timeAction.onkeyup = async e => {
			if (e.keyCode !== 13) return;
			var ids = Array.from(document.querySelectorAll(`#${tID} .tab:not(.hidden)`)).map(t =>t.id);
			tID === 'history' ? await removeTabsFromHistory(ids) : await wakeUpTabsAbruptly(ids);
		}
		header.append(wrapInDiv('flex', name, wrapInDiv('expando', expando)), timeAction);
		timeGroup.append(header);
		container.append(timeGroup);
	});

	var s = sleeping(CACHED_TABS);
	if (s.length > 0) s.sort((t1,t2) => t1.wakeUpTime - t2.wakeUpTime).forEach(st => {
		var timeGroup = document.getElementById(getTimeGroup(st));
		if (!timeGroup) return;
		var tab = buildTab(st)
		timeGroup.append(tab);
		buildTabActions(st, tab)
	})

	var awake = CACHED_TABS.filter(t => t.opened);
	if (awake.length > 0) {
		var hist_div = document.getElementById('history')
		awake.sort((t1,t2) => t2.opened - t1.opened).forEach(at => {
			var tab = buildTab(at);
			hist_div.append(tab);
			buildTabActions(at, tab);
		});
	}
	// "Never" is stored as 99999 days
	if (HISTORY >= 99999) document.getElementById('history-message').innerHTML = 'Tabs in your Pillowtab history are kept until you remove them. <a id="historyHref" href="./settings.html#history">Change this</a>';
	else document.getElementById('historyHref').innerText = `${HISTORY} day${HISTORY>1?'s':''}`
	updateTimeGroups();
}

function updateTimeGroups() {
	TIME_GROUPS.forEach(name => {
		var tg = document.getElementById(name.replace(/ /g,"_").toLowerCase())
		var tabCount = Array.from(tg.querySelectorAll('.tab')).filter(t => !t.classList.contains('hidden')).length;
		tg.classList.toggle('hidden', tabCount === 0)
		tg.querySelector('.time-action').classList.toggle('hidden', tabCount < 2);
	})
	var allTabs = document.querySelectorAll('.tab') || []
	var allTabsHidden = !allTabs.length || Array.from(allTabs).every(t => t.classList.contains('hidden'));

	document.querySelector('.instructions').classList.toggle('hidden', allTabs.length > 0);
	document.querySelector('.search-container').classList.toggle('hidden', allTabs.length < 2);
	document.getElementById('no-tabs').classList.toggle('hidden', !allTabsHidden);
	document.getElementById('api-message').classList.toggle('hidden', allTabsHidden)
	var histTabs = document.querySelectorAll('#history .tab') || [];
	document.getElementById('history-message').classList.toggle('hidden', !histTabs.length || Array.from(histTabs).every(t => t.classList.contains('hidden')))
}

/*	SEARCH 	*/
// Words that only match as whole words: states, and the relative and absolute dates of an entry.
// Typing part of a word ("fri", "pm") searches titles and addresses only, so dates don't flood the results.
function getSearchIndex(t) {
	if (SEARCH_INDEX.has(t)) return SEARCH_INDEX.get(t);
	var words = new Set();
	var add = list => list.forEach(w => words.add(w));
	if (!t.opened) add(['snoozed', 'sleeping', 'asleep', 'napping']);
	if (!t.opened && t.repeat) add(['recurring', 'repeating', 'repeat', 'every']);
	if (!t.opened && t.paused) add(['paused']);
	if (!t.opened && t.startUp) add(['startup', 'start', 'launch']);
	if (t.opened) add(['history', 'woke', 'awake']);
	if (t.opened && t.deleted) add(['deleted', 'removed']);
	if (t.opened && !t.deleted && t.opened < t.wakeUpTime) add(['manually']);
	if (t.tabs) add([t.selection ? 'selection' : 'window']);
	['wakeUpTime', 'timeCreated', 'modifiedTime'].forEach(type => add(getTimeGroup(t, type, true)));
	[t.opened || t.wakeUpTime, t.timeCreated].filter(Boolean).forEach(d => add([dayjs(d).format('dddd').toLowerCase(), dayjs(d).format('MMMM').toLowerCase()]));
	var index = {
		text: `${t.title || ''} ${t.url || ''}`.toLowerCase(),
		tabs: (t.tabs || []).map(lt => `${lt.title || ''} ${lt.url || ''}`.toLowerCase()),
		host: getSite(t.url),
		tabHosts: (t.tabs || []).map(lt => getSite(lt.url)),
		words
	};
	SEARCH_INDEX.set(t, index);
	return index;
}
function getSearchWords(query) {
	return query.toLowerCase()
		.replace(/\b(this|next|last) week\b/g, '$1_week')
		.replace(/\bnext (startup|launch)\b/g, 'startup')
		.split(/\s+/).filter(Boolean);
}
// Every word has to be found somewhere: the title or address, a tab inside a window, or the whole-word list above
function searchEntry(t, words) {
	var index = getSearchIndex(t);
	return words.every(w => index.text.includes(w) || index.tabs.some(lt => lt.includes(w)) || index.words.has(w));
}

function performSearch(query = SEARCH_QUERY) {
	SEARCH_QUERY = query.trim();
	var words = getSearchWords(SEARCH_QUERY);
	var active = isFiltering();
	document.body.classList.toggle('searching', active);
	document.querySelector('.search-container').classList.toggle('valid-search', active);
	var entries = new Map(CACHED_TABS.map(t => [t.id, t]));
	document.querySelectorAll('.tab').forEach(tabDiv => {
		var t = entries.get(tabDiv.id);
		var match = !t || !active || (matchesFilter(t) && searchEntry(t, words));
		tabDiv.classList.toggle('hidden', !match);
		highlightWords(tabDiv.querySelector('.tab-name'), match ? words : []);
		if (t && t.tabs) showMatchingTabs(tabDiv, t, match ? words : [], match ? FILTER.site : null);
	});
	clearSearchSelection();
	updateTimeGroups();
	countSearchItems();
}

var isFiltering = _ => SEARCH_QUERY.length > 0 || !!FILTER.type || !!FILTER.site;
function matchesFilter(t) {
	if (FILTER.type === 'sleeping' && t.opened) return false;
	if (FILTER.type === 'repeating' && (t.opened || !t.repeat)) return false;
	if (FILTER.type === 'history' && !t.opened) return false;
	if (FILTER.type === 'windows' && !t.tabs) return false;
	if (FILTER.site) {
		var index = getSearchIndex(t);
		if (index.host !== FILTER.site && !index.tabHosts.includes(FILTER.site)) return false;
	}
	return true;
}

// In a window or selection, list only the tabs that match (the chosen site, or the search words), expanded;
// with no tab matching, show it as usual
function showMatchingTabs(tabDiv, t, words, site) {
	var littleTabs = Array.from(tabDiv.querySelectorAll('.little-tab')), index = getSearchIndex(t);
	var hits = littleTabs.map((lt, i) => site
		? index.tabHosts[i] === site
		: words.length > 0 && words.some(w => index.tabs[i] && index.tabs[i].includes(w)));
	var anyHit = hits.some(Boolean);
	littleTabs.forEach((lt, i) => {
		lt.classList.toggle('search-miss', anyHit && !hits[i]);
		highlightWords(lt.querySelector('.tab-name'), anyHit && hits[i] ? words : []);
	});
	if (anyHit && tabDiv.classList.contains('collapsed')) {
		tabDiv.classList.remove('collapsed');
		tabDiv.classList.add('search-expanded');
	} else if (!anyHit && tabDiv.classList.contains('search-expanded')) {
		tabDiv.classList.add('collapsed');
		tabDiv.classList.remove('search-expanded');
	}
}

function highlightWords(el, words) {
	if (!el) return;
	if (el.dataset.text === undefined) el.dataset.text = el.textContent;
	var text = el.dataset.text;
	var parts = words.filter(w => !w.includes('_')).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	if (!parts.length) {
		if (el.querySelector('mark')) el.textContent = text;
		return;
	}
	var fragment = document.createDocumentFragment();
	text.split(new RegExp(`(${parts.join('|')})`, 'gi')).forEach((piece, i) => {
		fragment.append(i % 2 ? Object.assign(document.createElement('mark'), {textContent: piece}) : piece);
	});
	el.replaceChildren(fragment);
}

/*	SEARCH KEYS 	*/
// "/" or Ctrl+F jump to the search box; Up and Down move through the results; Enter opens one; Escape clears the search
function setUpSearchKeys(search) {
	document.addEventListener('keydown', e => {
		var typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName);
		var modalOpen = document.querySelector('.overlay.open');
		var searchShown = !document.querySelector('.search-container').classList.contains('hidden');
		if (!modalOpen && searchShown && ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'))) {
			e.preventDefault();
			search.focus();
			search.select();
			return;
		}
		if (modalOpen) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			var results = getSearchResults();
			var current = results.indexOf(document.activeElement);
			if (document.activeElement !== search && current === -1) return;
			e.preventDefault();
			var next = document.activeElement === search ? (e.key === 'ArrowDown' ? 0 : -1) : current + (e.key === 'ArrowDown' ? 1 : -1);
			if (next < 0) return selectSearchResult(null, search);
			if (next < results.length) selectSearchResult(results[next]);
		}
		if (e.key === 'Escape' && (document.activeElement === search || getSearchResults().includes(document.activeElement) || document.activeElement.closest('.filters'))) {
			// first clear the words, then the filters
			if (search.value) {
				search.value = '';
				search.dispatchEvent(new Event('input'));
			} else if (FILTER.type || FILTER.site) {
				setFilter({type: null, site: null});
			}
			selectSearchResult(null, search);
		}
		if (e.key === 'Enter' && document.activeElement === search) {
			var first = getSearchResults()[0];
			if (first) selectSearchResult(first);
		}
	});
}
/*	FILTERS 	*/
// "www.github.com" and "github.com" are the same site
var getSite = url => { var h = url && getHostname(url); return h ? h.replace(/^www\./, '') : undefined };
function setUpFilters() {
	document.querySelectorAll('.filters .filter[data-filter]').forEach(b => b.addEventListener('click', _ => {
		setFilter({type: FILTER.type === b.dataset.filter ? null : b.dataset.filter});
	}));
	document.querySelector('.filters .site-filter').addEventListener('click', _ => setFilter({site: null}));
}
function setFilter(change) {
	Object.assign(FILTER, change);
	document.querySelectorAll('.filters .filter[data-filter]').forEach(b => {
		b.classList.toggle('active', FILTER.type === b.dataset.filter);
		b.setAttribute('aria-pressed', FILTER.type === b.dataset.filter);
	});
	var siteButton = document.querySelector('.filters .site-filter');
	siteButton.textContent = FILTER.site || '';
	siteButton.classList.toggle('hidden', !FILTER.site);
	siteButton.classList.toggle('active', !!FILTER.site);
	performSearch();
}
// clicking a site's icon shows everything from that site; clicking it again shows everything
function addSiteFilterClick(icon, url) {
	var site = getSite(url);
	if (!site) return;
	icon.classList.add('site-icon');
	icon.title = `Show everything from ${site}`;
	icon.addEventListener('click', e => {
		e.stopPropagation();
		setFilter({site: FILTER.site === site ? null : site});
		window.scrollTo({top: 0, behavior: 'smooth'});
	});
}

// the titles of visible entries, and the visible tabs inside expanded windows, in page order
function getSearchResults() {
	return Array.from(document.querySelectorAll('.time-group:not(.hidden) .tab:not(.hidden) .title-container .tab-name, .time-group:not(.hidden) .tab:not(.hidden):not(.collapsed) .little-tab:not(.search-miss) .tab-name'))
		.filter(el => el.offsetParent !== null);
}
function selectSearchResult(el, fallback) {
	clearSearchSelection();
	if (!el) return fallback && fallback.focus();
	(el.closest('.little-tab') || el.closest('.tab')).classList.add('search-current');
	el.focus();
	el.scrollIntoView({block: 'nearest'});
}
function clearSearchSelection() {
	document.querySelectorAll('.search-current').forEach(el => el.classList.remove('search-current'));
}

function countSearchItems() {
	var all = document.querySelectorAll('.time-group .tab').length;
	var visible = document.querySelectorAll('.time-group .tab:not(.hidden)').length;
	document.querySelector('.search-container').setAttribute('data-search', `Showing ${visible} out of ${all} items`);
}

function buildTabActions(t, tabDiv) {
	tabDiv = tabDiv || document.getElementById(t.id);

	var tabName = tabDiv.querySelector('.tab-name');
	var wakeUpBtn = tabDiv.querySelector('img.wakeup-button');
	var menuBtn = tabDiv.querySelector('img.overflow-button');
	var removeBtn = tabDiv.querySelector('img.remove-button');

	if (!t.tabs) tabName.setAttribute('tabIndex', 0);
	// if (!t.tabs) tabName.onclick = _ => openTab(t);
	// if (!t.tabs) tabName.onkeyup = e => { if (e.keyCode === 13) openTab(t)};

	if (t.opened) {
		wakeUpBtn.remove();
		menuBtn.remove();
		removeBtn.remove();

		// using new wakeup button as snooze again button for layout purposes
		var newEditBtn = Object.assign(document.createElement('img'), {className:'edit-button', src: '../icons/ext-icon-128.png', tabIndex: 0});
		newEditBtn.onclick = _ => openPopupModal(t.id, 'edit', tabDiv.querySelector('img.icon').getAttribute('src') === '../icons/unknown.svg');
		newEditBtn.onkeyup = e => {if (e.keyCode === 13) openPopupModal(t.id, 'edit', tabDiv.querySelector('img.icon').getAttribute('src') === '../icons/unknown.svg')}
		tabDiv.querySelector('.wakeup-btn-container').classList.add('again')
		tabDiv.querySelector('.wakeup-btn-container').append(newEditBtn);

		var newRemoveBtn = Object.assign(document.createElement('img'), {className:'remove-button', src: '../icons/close.svg', tabIndex: 0});
		newRemoveBtn.onclick = async _ => await removeTabsFromHistory([t.id])
		newRemoveBtn.onkeyup = async e => {if (e.keyCode === 13) await removeTabsFromHistory([t.id])}
		tabDiv.querySelector('.remove-btn-container').append(newRemoveBtn)
	} else {
		wakeUpBtn.onclick = async _ => await wakeUpTabsAbruptly([t.id]);
		wakeUpBtn.onkeyup = async e => {if (e.keyCode === 13) await wakeUpTabsAbruptly([t.id])}
		menuBtn.onclick = _ => openOverflowForDiv(tabDiv);
		menuBtn.onkeyup = e => {if (e.keyCode === 13) openOverflowForDiv(tabDiv)}
		removeBtn.onclick = async _ => await sendTabsToHistory([t.id])
		removeBtn.onkeyup = async e => {if (e.keyCode === 13) await sendTabsToHistory([t.id])}

		// menu items
		var editSnoozeTimeMenuItem = '', dupeMenuItem = '', pauseMenuItem = '', resumeMenuItem = ''
		editSnoozeTimeMenuItem = wrapInDiv({className: 'overflow-menu-item edit-time', innerText: 'Edit Snooze Time', tabIndex: 0});
		editSnoozeTimeMenuItem.onclick = _ => openPopupModal(t.id, 'edit', tabDiv.querySelector('img.icon').getAttribute('src') === '../icons/unknown.svg');
		dupeMenuItem = wrapInDiv({className: 'overflow-menu-item duplicate', innerText: 'Duplicate & Change Time', tabIndex: 0});
		dupeMenuItem.onclick = _ => openPopupModal(t.id, 'clone', tabDiv.querySelector('img.icon').getAttribute('src') === '../icons/unknown.svg');
		if (t.repeat) {
			if (!t.paused) {
				pauseMenuItem = wrapInDiv({className: 'overflow-menu-item pause', innerText: 'Pause Wakeups', tabIndex: 0});
				pauseMenuItem.onclick = _ => togglePause(t, 'pause');
			}
			if (t.paused) {
				resumeMenuItem = wrapInDiv({className: 'overflow-menu-item resume', innerText: 'Resume Wakeups', tabIndex: 0});
				resumeMenuItem.onclick = _ => togglePause(t, 'resume');
			}
		}
		var menu = tabDiv.querySelector('.overflow-menu');
		while (menu.firstChild) menu.removeChild(menu.firstChild);
		menu.append(editSnoozeTimeMenuItem, dupeMenuItem, pauseMenuItem, resumeMenuItem);
	}
	tabDiv.querySelector('.wakeup-label').innerText = t.deleted ? 'Deleted on' : (t.opened ? `Woke up ${t.opened < t.wakeUpTime ? 'manually' : ''} on` : t.repeat ? 'Next Wake Up' : 'Waking up')
	tabDiv.querySelector('.wakeup-time').innerText = t.opened ? dayjs(t.opened).format('dddd, D MMM') : t.paused ? 'Paused' : formatSnoozedUntil(t);
	tabDiv.querySelector('.wakeup-time').title = dayjs(t.opened ? t.opened : t.wakeUpTime).format(`${getHourFormat(true)} [on] ddd, D MMMM YYYY`);
	return tabDiv;
}

function buildTab(t) {
	var title, tab = wrapInDiv({className:`tab${t.tabs ? ' window collapsed':''}`, id: t.id});

	var icon = Object.assign(document.createElement('img'), {
		className: `icon ${t.tabs ? 'dropdown':'hidden lozad'}`,
		tabIndex: t.tabs ? 0 : -1,
		src: '../icons/unknown.svg'
	});
	icon.onerror = _ => icon.src = '../icons/unknown.svg';
	if (t.tabs) icon.src = '../icons/dropdown.svg';
	if (!t.tabs) icon.setAttribute('data-src', getFaviconUrl(t.url));
	var iconContainer = wrapInDiv('icon-container', icon);
	if (!t.tabs) addSiteFilterClick(icon, t.url);

	if (t.tabs) {
		title = wrapInDiv({className: 'tab-name', innerText: t.title, title: t.url ?? ''});
	} else {
		title = Object.assign(document.createElement('a'), {className: 'tab-name', href: t.url, text: t.title, target: '_blank'})
	}

	var startedNap = wrapInDiv({className:'nap-time', innerText: `Started napping at ${dayjs(t.timeCreated).format(`${getHourFormat(dayjs(t.timeCreated).minute() !== 0)} [on] ddd D MMM YYYY`)}`})
	if (t.modifiedTime) startedNap.innerText = `Last modified at ${dayjs(t.modifiedTime).format(`${getHourFormat(dayjs(t.modifiedTime).minute() !== 0)} [on] ddd D MMM YYYY`)}`;
	var titleContainer = wrapInDiv('title-container', title, startedNap);

	var wakeUpTimeContainer = wrapInDiv('wakeup-time-container', wrapInDiv('wakeup-label'), wrapInDiv('wakeup-time'));

	var littleTabs = '';
	if (t.tabs && t.tabs.length) {
		littleTabs = wrapInDiv('tabs');
		t.tabs.forEach(lt => {
			var littleIcon = Object.assign(document.createElement('img'), {className: 'little-icon lozad'});
			littleIcon.onerror = _ => littleIcon.src = '../icons/unknown.svg';
			littleIcon.setAttribute('data-src', getFaviconUrl(lt.url))
			addSiteFilterClick(littleIcon, lt.url);
			var littleTitle = Object.assign(document.createElement('a'), {className: 'tab-name', href: lt.url, text: lt.title, target: '_blank', tabIndex: 0})
			var littleTab = wrapInDiv({className: 'little-tab'}, littleIcon, littleTitle);
			littleTabs.append(littleTab);
		});

		[iconContainer, titleContainer].forEach(c => c.addEventListener('click', _ => tab.classList.toggle('collapsed')))
		iconContainer.onkeyup = e => {if (e.keyCode === 13) tab.classList.toggle('collapsed')}
		title.tabIndex = 0;
		// keydown, so the Enter that jumps here from the search box doesn't also toggle it on keyup
		title.onkeydown = e => {if (e.key === 'Enter') tab.classList.toggle('collapsed')}
	}

	var wakeUpBtn = Object.assign(document.createElement('img'), {className:'wakeup-button', src: '../icons/sun.svg', tabIndex: 0});
	var wakeUpBtnContainer = wrapInDiv('wakeup-btn-container tooltip', wakeUpBtn);

	var overflowBtn = Object.assign(document.createElement('img'), {className:'overflow-button', src: '../icons/menu.svg', tabIndex: 0});
	var overflowBtnContainer = wrapInDiv('overflow-btn-container tooltip', overflowBtn);

	var overflowMenuContainer = wrapInDiv({className: 'overflow-menu'});

	var removeBtn = Object.assign(document.createElement('img'), {className:'remove-button', src: '../icons/close.svg', tabIndex: 0});
	var removeBtnContainer = wrapInDiv('remove-btn-container tooltip', removeBtn);

	tab.append(iconContainer, titleContainer, wakeUpTimeContainer, wakeUpBtnContainer, overflowBtnContainer, removeBtnContainer, overflowMenuContainer, littleTabs);
	return tab;
}

function getTimeGroup(tab, timeType = 'wakeUpTime', searchQuery = false) {
	if (!searchQuery && tab.opened) return 'history';
	if (!searchQuery && tab.repeat) return 'recurring';
	if (!searchQuery && tab.startUp) return 'next_startup';

	var group = [];
	if (!tab.opened && !tab[timeType]) return group;
	var now = dayjs(), time = searchQuery && tab.opened ? dayjs(tab.opened) : dayjs(tab[timeType]);
	// a sleeping tab whose time has passed but hasn't woken yet (e.g. while the browser was offline) has no group of its own
	if (!searchQuery && time.valueOf() <= now.valueOf()) return 'today';
	// isSame() compares the whole date, so this also works across New Year (week() and dayOfYear() restart at 1)
	if (time.isSame(now.subtract(1, 'week'), 'week')) 	group.push('last_week');
	if (time.isSame(now.subtract(1, 'd'), 'd')) 		group.push('yesterday');
	if (time.isSame(now, 'd')) 							group.push('today');
	if (time.isSame(now.add(1, 'd'), 'd')) 				group.push('tomorrow');
	if (time.isSame(now, 'week')) 						group.push('this_week');
	if (time.isSame(now.add(1, 'week'), 'week')) 		group.push('next_week');
	if (time.valueOf() > now.add(1, 'week').valueOf())														group.push('later');
	return searchQuery ? group : group[0];
}

function openPopupModal(tabId, type, imgMissing) {
	closeOverflows();
	var overlay = document.querySelector('body > .popup-overlay');
	overlay.style.top = window.scrollY + 'px';
	var iframe = document.createElement('iframe');
	iframe.setAttribute('tabIndex', '-1');
	iframe.src = './popup.html?type=' + type + '&tabId=' + tabId + (imgMissing ? '&noImg=true' : '');
	iframe.setAttribute('scrolling', 'no');
	overlay.append(iframe);
	overlay.classList.add('open');
	setTimeout(_ => {try {iframe.contentWindow.focus()} catch(e){}}, 200);
	bsf.freeze();
	overlay.addEventListener('click', closeModalOnOutsideClick, {once: true});
	document.addEventListener('keyup', closeModalOnOutsideClick);
}
function deleteTabFromDiv(tabId) {
	document.getElementById(tabId).outerHTML = '';
}

function closeModalOnOutsideClick(e) {
	if (e.keyCode && e.keyCode === 27) {
		closePopupModal();
		closeOverflows();
	}
	if (e.target && (e.target.classList.contains('popup-overlay'))) closePopupModal();
	if (e.target && (e.target.classList.contains('overflow-overlay'))) closeOverflows();
}

function resizePopupIframe() {
	var frame = document.querySelector('body > .popup-overlay > iframe');
	frame.style.height = (frame.contentWindow.document.documentElement.scrollHeight + 8) + 'px';
}

function closePopupModal() {
	var overlay = document.querySelector('body > .popup-overlay');
	overlay.removeEventListener('click', closeModalOnOutsideClick);
	document.removeEventListener('keyup', closeModalOnOutsideClick);
	overlay.classList.remove('open');
	if (overlay.querySelector('iframe')) overlay.querySelector('iframe').remove();
	overlay.style.top = '';
	bsf.unfreeze()
}

function overflowMenuKeyboardNav(e) {
	if (e.which && e.which === 38) console.log('up');
	if (e.which && e.which === 40) console.log('down');
	if (e.which && (e.which === 13 || e.which === 32)) console.log('enter');
}

function openOverflowForDiv(div) {
	div.querySelector('.overflow-menu').classList.add('show');
	div.querySelector('.overflow-menu').querySelector('.overflow-menu-item').focus();
	var overlay = document.querySelector('body > .overflow-overlay');
	overlay.classList.add('open');
	overlay.addEventListener('click', closeModalOnOutsideClick, {once: true});
	document.addEventListener('keyup', closeModalOnOutsideClick);
	document.addEventListener('keyup', overflowMenuKeyboardNav);
}
function closeOverflows() {
	document.querySelectorAll('.overflow-menu.show').forEach(m => m.classList.remove('show'));
	var overlay = document.querySelector('body > .overflow-overlay');
	overlay.classList.remove('open');
	overlay.removeEventListener('click', closeModalOnOutsideClick);
	document.removeEventListener('keyup', closeModalOnOutsideClick);
	document.removeEventListener('keyup', overflowMenuKeyboardNav);
}
async function togglePause(t, state) {
	t.paused = state === 'pause'
	if (state === 'resume') {
		t.wakeUpTime = await calculateNextSnoozeTime(t.repeat)
	}
	await saveTab(t);
	closeOverflows();
	buildTabActions(t, document.getElementById(t.id))
}

async function initializeExpandos() {
	var o = await getOptions('napCollapsed');
	document.querySelectorAll('.expando').forEach(e => {
		var group = e.closest('.time-group');
		var img = e.querySelector('img');

		e.addEventListener('click', async _ => {
			var nc = await getOptions('napCollapsed') || [];
			if (img.classList.contains('collapsed')) {
				img.src = '../icons/collapse.svg';
				img.classList.remove('collapsed');
				img.classList.add('expanded');
				group.classList.remove('group-collapsed');
				await saveOption('napCollapsed', nc.filter(id => id !== group.id));
			} else if (img.classList.contains('expanded')) {
				img.src = '../icons/expand.svg';
				img.classList.remove('expanded');
				img.classList.add('collapsed');
				group.classList.add('group-collapsed');
				nc.push(group.id);
				await saveOption('napCollapsed', nc);
			}
		});
		if (o && o.length && o.includes(group.id)) e.click();
	})
}

async function wakeUpTabsAbruptly(ids) {
	if (!ids) return;
	CACHED_TABS.filter(t => ids.includes(t.id) && !t.repeat).forEach(t => t.opened = dayjs().valueOf())
	sendMessage({logOptions: ['manually', ids]});
	await saveTabs(CACHED_TABS);
	for (var t of CACHED_TABS.filter(n => ids.includes(n.id))) {
		t.tabs && t.tabs.length ? (t.selection ? await openSelection(t) : await openWindow(t)) : await openTab(t);
	}
	updateTimeGroups();
}

async function sendTabsToHistory(ids) {
	console.log('hi');
	if (!ids) return;
	CACHED_TABS.filter(t => ids.includes(t.id)).forEach(t => {
		['startUp', 'paused'].forEach(prop => delete t[prop]);
		t.opened = dayjs().valueOf();
		t.deleted = true;
	});
	sendMessage({logOptions: ['history', ids]});
	await saveTabs(CACHED_TABS);
	updateTimeGroups();
}

async function removeTabsFromHistory(ids) {
	if (!ids || (ids.length > 1 && !confirm('Are you sure you want to remove multiple tabs? \nYou can\'t undo this.'))) return;
	var tabs = CACHED_TABS;
	tabs = tabs.filter(t => !ids.includes(t.id));
	sendMessage({logOptions: ['delete', ids]});
	await saveTabs(tabs);
	updateTimeGroups();
}

async function checkForUpdates() {
	var p = await new Promise(r => chrome.storage.local.get(['updated'], r));
	if (!p || !p.updated) return;

	if (!document.querySelector('.changelog-container').classList.contains('disabled')) {
		var overlay = document.querySelector('body > .changelog-overlay');
		overlay.querySelector('#v').innerText = `to v${chrome.runtime.getManifest().version}`;
		overlay.classList.add('open');
		bsf.freeze();
		overlay.addEventListener('click', closeChangelog, {once: true});
		document.addEventListener('keyup', closeChangelog);
	}

	await new Promise(r => chrome.storage.local.remove(['updated'], r));
}

function closeChangelog(e) {
	if (e && ((e.keyCode && e.keyCode === 27) || (e.target && e.target.classList.contains('changelog-overlay')))) {
		var overlay = document.querySelector('body > .changelog-overlay');
		overlay.removeEventListener('click', closeChangelog);
		document.removeEventListener('keyup', closeChangelog);
		overlay.classList.remove('open');
		bsf.unfreeze()
	}
}

var debugMode = pretty => document.querySelectorAll('.tab').forEach(t => t.onclick = async _ => console.log(pretty ? await getPrettyTab(t.id) : await getSnoozedTabs([t.id])));

window.onload = init