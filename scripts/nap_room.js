// Snoozed tabs (html/nap-room.html): every snoozed entry on a timeline, in the order it comes back, plus history.
// The page is drawn from CACHED_TABS by render(); any change (storage, search, filters, the clock) draws it again.

var HISTORY = -1, CACHED_TABS = [], observer, SEARCH_QUERY = '', FILTER = {type: null, site: null};
var COLLAPSED = [];             // group ids collapsed by the user (saved as napCollapsed)
var EXPANDED = new Set();       // windows and selections whose tabs are listed
var MORE = new Set();           // time blocks showing all their tabs
var TAIL_OPEN = false;          // "Later" listed in full instead of as a calendar strip
var DENSITY = null;             // 'compact' | 'comfortable' | null (automatic: compact above 25 sleeping entries)
var LAST_MINUTE = 0, LAST_DAY = '';
var COMPACT_ABOVE = 25, BLOCK_SHOWN = 3, TAIL_FROM = 4;
var SYNC_VIEW = {on: false, names: {}, unsynced: []};	// Settings › Sync: which device each snooze came from

var GROUP_NAMES = {due: _ => t('nap_group_due'), next_startup: _ => t('nap_group_next_startup'), today: _ => t('nap_group_today'), tomorrow: _ => t('nap_group_tomorrow'),
	this_week: _ => t('nap_group_this_week'), next_week: _ => t('nap_group_next_week'), later: _ => t('nap_group_later'), recurring: _ => t('nap_group_recurring'), history: _ => t('nap_group_history')};
var groupName = id => GROUP_NAMES[id]();
var MAIN_ORDER = ['due', 'next_startup', 'today', 'tomorrow', 'this_week', 'next_week', 'later'];

async function init() {
	await WEEK_START_READY;	// "Week starts on" decides where weeks begin
	document.getElementById('brand').addEventListener('click', e => {e.preventDefault(); window.scrollTo({top: 0, behavior: 'smooth'})});
	try {DENSITY = localStorage.getItem('napDensity')} catch (e) {}

	observer = lozad();
	// a site icon that can't be loaded shows the unknown icon (lozad sets its own, missing, fallback)
	document.addEventListener('error', e => {
		var img = e.target;
		if (!img || img.tagName !== 'IMG' || img.dataset.failed) return;
		img.dataset.failed = 'true';
		img.src = '../icons/unknown.svg';
	}, true);

	chrome.storage.onChanged.addListener(async (changes, area) => {
		if (changes.snoozed) {
			CACHED_TABS = changes.snoozed.newValue || [];
			updateTabs();
		}
		// a device renamed, sync turned on or off, a snooze that didn't fit
		if (changes.syncConfig || changes.syncState || (area === 'sync' && Object.keys(changes).some(k => k.startsWith('d:')))) {
			SYNC_VIEW = await getSyncView();
			updateTabs();
		}
	});
	// not an async listener: Chrome takes the promise an async listener returns as its reply, which would answer
	// messages meant for others (the offscreen document's colour scheme) with nothing
	chrome.runtime.onMessage.addListener(msg => {
		if (msg.updateDash) (async _ => {
			CACHED_TABS = await getSnoozedTabs();
			updateTabs();
		})();
	});
	document.addEventListener('visibilitychange', _ => {if (!document.hidden) {SEARCH_INDEX = new WeakMap(); updateTabs()}});
	await fetchHourFormat();

	var search = document.getElementById('search'), searchTimer;
	search.addEventListener('input', _ => {
		var searching = search.value.trim().length > 0;
		// wait for a short pause in typing; clearing the box applies at once
		clearTimeout(searchTimer);
		searchTimer = setTimeout(_ => performSearch(search.value), searching ? 120 : 0);
	});
	setUpSearchKeys(search);
	setUpFilters();
	setUpActions();

	CACHED_TABS = await getSnoozedTabs();
	try { SYNC_VIEW = await getSyncView() } catch (e) {}
	HISTORY = await getOptions('history');
	COLLAPSED = await getOptions('napCollapsed') || [];
	if (!Array.isArray(COLLAPSED)) COLLAPSED = [];

	// opened from the address bar ("zz" + words): start with that search
	if (getUrlParam('q')) {
		search.value = getUrlParam('q');
		SEARCH_QUERY = search.value.trim();
	}
	render();
	showDrawnPage();
	window.addEventListener('resize', debounce(_ => renderOverview(), 120));
	// the now line, relative times and Due now follow the clock
	setInterval(tick, 15000);

	if (getBrowser() === 'safari') sendMessage({wakeUp: true});
	checkForUpdates();
}

function tick() {
	var minute = Math.floor(Date.now() / 60000);
	if (minute === LAST_MINUTE || document.hidden) return;
	if (document.querySelector('.popup-overlay.open') || !document.getElementById('menu').classList.contains('hidden')) return;
	if (dayjs().format('YYYYMMDD') !== LAST_DAY) SEARCH_INDEX = new WeakMap();
	render();
}

// kept for the listeners above and other callers: everything is drawn again from CACHED_TABS
function updateTabs() {
	render();
}
var updateTimeGroups = _ => render();

/*	TEXT 	*/
var esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
var is24 = _ => HOUR_FORMAT === 24;
// a time as mono figures with a small am/pm: 9:00<i>am</i>
var tmHTML = ms => {
	var d = dayjs(ms);
	return `<span class="tm">${is24() ? d.format('HH:mm') : `${d.format('h:mm')}<i>${d.format('a')}</i>`}</span>`;
};
var timeText = ms => dayjs(ms).format(is24() ? 'HH:mm' : t('nap_fmt_time'));
// "Sat 19", or "Thu 14 Jan" further out, with the year when it isn't this year
function dayLabel(ms, short = true) {
	var d = dayjs(ms), now = dayjs();
	if (d.year() !== now.year()) return d.format(t('nap_fmt_day_year'));
	return short && Math.abs(d.diff(now, 'd')) < 13 ? d.format(t('nap_fmt_day_short')) : d.format(t('nap_fmt_day'));
}
// "today @ 8:52 am", "yesterday @ 6:10 pm", "Fri 11 Dec @ 4:12 pm", "3 Nov", "3 Nov 2025"
function whenText(ms) {
	var d = dayjs(ms), now = dayjs();
	if (d.isSame(now, 'd')) return t('nap_when_today', timeText(ms));
	if (d.isSame(now.subtract(1, 'd'), 'd')) return t('nap_when_yesterday', timeText(ms));
	if (now.diff(d, 'd') < 7) return t('nap_when_day', d.format(t('nap_fmt_day')), timeText(ms));
	return d.format(d.year() === now.year() ? t('nap_fmt_day') : t('nap_fmt_date_year'));
}
// "in 1 h 10 min", "in 21 h", "in 5 days", "due 2 h ago"
function relText(ms) {
	var diff = ms - Date.now(), m = Math.round(Math.abs(diff) / 60000);
	if (m < 1) return t('nap_rel_now');
	var s = m < 60 ? tn('nap_dur_min', m) : m < 600 ? (m % 60 ? t('nap_dur_h_min', Math.floor(m / 60), m % 60) : tn('nap_dur_h', Math.floor(m / 60))) : m < 2880 ? tn('nap_dur_h', Math.round(m / 60)) : tn('nap_dur_days', Math.round(m / 1440));
	return diff < 0 ? t('nap_rel_due_ago', s) : t('nap_rel_in', s);
}
var DAY_PLURAL = [_ => t('nap_days_sun'), _ => t('nap_days_mon'), _ => t('nap_days_tue'), _ => t('nap_days_wed'), _ => t('nap_days_thu'), _ => t('nap_days_fri'), _ => t('nap_days_sat')];
// how a repeating entry repeats: "Weekdays @ 9:00 am", "Every evening @ 6:00 pm", "Monthly on the 1st @ 9:00 am"
function repeatLabel(tab) {
	var r = tab.repeat || {}, at = r.time && r.type !== 'daily_morning' && r.type !== 'daily_evening'
		? timeText(dayjs().hour(r.time[0]).minute(r.time[1]).valueOf())
		: timeText(tab.wakeUpTime);
	if (r.type === 'startup') return t('nap_repeat_launch');
	if (r.type === 'hourly') return t('nap_repeat_hourly', String((r.time || [0, 0])[1]).padStart(2, '0'));
	if (r.type === 'daily') return t('nap_repeat_daily', at);
	if (r.type === 'daily_morning') return t('nap_repeat_morning', at);
	if (r.type === 'daily_evening') return t('nap_repeat_evening', at);
	if (r.weekly && r.weekly.length) {
		// in week order, from the "Week starts on" day
		var ws = (dayjs.Ls[dayjs.locale()] || {}).weekStart || 0, days = r.weekly.slice().sort((a, b) => (a - ws + 7) % 7 - (b - ws + 7) % 7);
		var sorted = days.slice().sort(asc).join();
		if (sorted === '1,2,3,4,5') return t('nap_repeat_weekdays', at);
		if (sorted === '0,6') return t('nap_repeat_weekends', at);
		if (days.length === 7) return t('nap_repeat_daily', at);
		return t('nap_repeat_days', days.map(d => DAY_PLURAL[d]()).join(', '), at);
	}
	if (r.monthly && r.monthly.length) return t('nap_repeat_monthly', r.monthly.slice().sort(asc).map(getOrdinal).join(', '), at);
	return t('nap_repeat_other', at);
}

// Titles for display only (stored titles never change):
// a raw address loses its scheme and tracking parameters; " - YouTube" goes when it only repeats the site's name.
var TRACKING = /^(utm_[a-z_]+|fbclid|gclid|gclsrc|dclid|msclkid|mc_cid|mc_eid|igshid|yclid|twclid|ttclid|_hsenc|_hsmi|_ga|_gl|ref_src|ref_url|oly_[a-z_]+|vero_[a-z_]+|wickedid|mkt_tok|spm|si)$/i;
function cleanUrl(u) {
	try {
		var url = new URL(/^[a-z][\w+.-]*:/i.test(u) ? u : 'https://' + u);
		[...url.searchParams.keys()].filter(k => TRACKING.test(k)).forEach(k => url.searchParams.delete(k));
		var s = url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '') + (url.searchParams.toString() ? '?' + url.searchParams.toString() : '');
		return s || u;
	} catch (e) {return u}
}
var TLD_PARTS = ['com', 'org', 'net', 'co', 'gov', 'ac', 'edu', 'ne', 'or', 'go'];
function suffixIsSite(suffix, url) {
	var host = getSite(url);
	if (!host) return false;
	var labels = host.toLowerCase().split('.');
	labels.pop();
	if (labels.length > 1 && TLD_PARTS.includes(labels[labels.length - 1])) labels.pop();
	var core = labels[labels.length - 1] || '';
	var words = suffix.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), squash = words.join('');
	if (!words.length || core.length < 2) return false;
	return squash === core || (core.length > 2 && squash.startsWith(core)) || words[0] === core || words.every(w => labels.includes(w));
}
function cleanTitle(tab) {
	var title = (tab.title || '').trim();
	if (!title) return tab.url ? cleanUrl(tab.url) : t('nap_untitled');
	if (title === tab.url || /^(https?:\/\/|www\.)\S+$/i.test(title)) return cleanUrl(title);
	var m = title.match(/^(.*\S)\s+[-–—|·•:]\s+([^-–—|·•:]{2,40})$/);
	return m && suffixIsSite(m[2], tab.url) ? m[1] : title;
}
// "5 selected tabs from 1 website" reads as the first tab's title "and 4 more" (titles are stored in English)
var GENERATED_TITLE = /^\d+ (selected )?tabs? from \d+ (different )?websites?$/i;
function displayTitle(tab) {
	if (tab.tabs && tab.tabs.length && (!tab.title || GENERATED_TITLE.test(tab.title))) {
		var first = cleanTitle(tab.tabs[0]);
		return tab.tabs.length > 1 ? tn('nap_title_and_more', tab.tabs.length - 1, isolate(first)) : isolate(first);
	}
	return isolate(cleanTitle(tab));
}
function siteCount(tabs) {
	return new Set(tabs.map(lt => getSite(lt.url)).filter(Boolean)).size;
}
function metaText(tab) {
	var when = whenText(tab.modifiedTime || tab.timeCreated);
	var snoozed = (tab.modifiedTime ? t('nap_meta_edited', when) : t('nap_meta_snoozed', when)) + syncText(tab);
	if (tab.tabs) return `${kindName(tab)} · ${tn('nap_tabs_from_sites', tab.tabs.length, tn('nap_sites', siteCount(tab.tabs)))} · ${snoozed}`;
	return `${getSite(tab.url) || getBetterUrl(tab.url || '')} · ${snoozed}`;
}
// With sync on: " · from Firefox on Mac" for a snooze made on another device, " · not synced" for one that didn't fit
function syncText(tab) {
	if (!SYNC_VIEW.on || tab.opened) return '';
	if (SYNC_VIEW.unsynced.includes(tab.id)) return ' · ' + t('nap_not_synced');
	return tab.device && tab.device !== SYNC_VIEW.me && SYNC_VIEW.names[tab.device] ? ' · ' + t('nap_from_device', SYNC_VIEW.names[tab.device]) : '';
}
var kindName = tab => tab.selection ? t('nap_kind_selection') : t('nap_kind_window');

/*	GROUPS 	*/
function groupOf(t, now = Date.now()) {
	if (t.opened) return 'history';
	if (t.repeat) return 'recurring';
	if (t.startUp) return 'next_startup';
	if (t.wakeUpTime <= now) return 'due';
	var g = getTimeGroup(t);
	return MAIN_ORDER.includes(g) ? g : 'later';
}
var sortByWake = (a, b) => a.wakeUpTime - b.wakeUpTime;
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
function visibleEntries(words) {
	if (!isFiltering()) return CACHED_TABS.slice();
	return CACHED_TABS.filter(e => matchesFilter(e) && matchesSearch(e, words));
}
// The search words are English ("repeating", "due now", "this week"). In another language the page's own names for
// the groups and filters find the same entries, and still match titles as typed.
var SEARCH_ALIASES = null;
function searchAliases() {
	if (SEARCH_ALIASES) return SEARCH_ALIASES;
	if (/^en\b/i.test(LOCALE)) return SEARCH_ALIASES = [];
	var names = [[t('nap_filter_sleeping'), 'snoozed'], [t('nap_filter_repeating'), 'repeating'], [t('nap_filter_windows'), 'window'], [t('nap_filter_history'), 'history'],
		[t('nap_kind_window'), 'window'], [t('nap_kind_selection'), 'selection'], [t('nap_paused'), 'paused'], [t('nap_day_yesterday'), 'yesterday'],
		...['due', 'next_startup', 'today', 'tomorrow', 'this_week', 'next_week', 'later', 'recurring', 'history'].map(g => [groupName(g), {next_startup: 'startup'}[g] || g])];
	return SEARCH_ALIASES = names.map(([name, w]) => [name.toLowerCase().trim(), w]).filter(([name, w]) => name && name !== w);
}
// a name of several words becomes its one search word ("diese woche" -> this_week)
function napSearchWords(query) {
	var q = query.toLowerCase();
	searchAliases().filter(([name]) => /\s/.test(name)).forEach(([name, w]) => q = q.split(name).join(` ${w} `));
	return getSearchWords(q);
}
function matchesSearch(entry, words) {
	return words.every(w => searchEntry(entry, [w]) || searchAliases().some(([name, a]) => name === w && searchEntry(entry, [a])));
}
// tabs that share a wake minute form one block: the time once, the tabs under it
function blocksOf(entries) {
	var out = [];
	entries.forEach(t => {
		var b = out[out.length - 1], minute = Math.floor(t.wakeUpTime / 60000);
		if (b && !t.tabs && !b[0].tabs && Math.floor(b[0].wakeUpTime / 60000) === minute) b.push(t);
		else out.push([t]);
	});
	return out;
}
// history: one row per page per day; a page reopened again that day (a repeating snooze) folds into it with a count
function historyDays(entries) {
	var days = new Map();
	entries.slice().sort((a, b) => b.opened - a.opened).forEach(t => {
		var key = dayjs(t.opened).format('YYYY-MM-DD');
		if (!days.has(key)) days.set(key, {day: dayjs(t.opened).startOf('d').valueOf(), rows: new Map(), count: 0});
		var d = days.get(key), fold = `${t.url || (t.tabs || []).map(lt => lt.url).join('|')}|${t.title}`;
		d.count++;
		d.rows.has(fold) ? d.rows.get(fold).push(t) : d.rows.set(fold, [t]);
	});
	return [...days.values()];
}

/*	RENDER 	*/
function render() {
	var now = Date.now();
	LAST_MINUTE = Math.floor(now / 60000);
	LAST_DAY = dayjs().format('YYYYMMDD');
	var focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null;
	var words = napSearchWords(SEARCH_QUERY);
	var filtering = isFiltering();
	var all = CACHED_TABS, asleep = sleeping(all), hist = all.filter(t => t.opened);
	var shown = visibleEntries(words), shownIds = new Set(shown.map(t => t.id));
	var main = shown.filter(t => !t.opened && !t.repeat);
	// two columns (repeating and history at the side) only for the plain timeline
	var twoCols = !filtering && main.length > 0;
	var compact = DENSITY ? DENSITY === 'compact' : asleep.length > COMPACT_ABOVE;

	document.body.classList.toggle('searching', filtering);
	document.getElementById('page').classList.toggle('compact', compact);
	document.querySelectorAll('#density [data-density]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.density === 'compact') === compact));

	// nothing at all: the first-run page
	var empty = all.length === 0;
	document.getElementById('empty').classList.toggle('hidden', !empty);
	['nap-head', 'overview', 'filters', 'cols'].forEach(id => document.getElementById(id).classList.toggle('hidden', empty));
	var searchInput = document.getElementById('search');
	searchInput.disabled = all.length < 2 && !searchInput.value;
	document.getElementById('search-box').classList.toggle('disabled', searchInput.disabled);
	if (empty) {
		renderEmpty();
		renderFooter(false, false);
		return;
	}

	renderHead(asleep, hist, now);
	renderOverview(shownIds);
	renderFilterCounts(asleep, hist, shown, filtering);

	var container = document.getElementById('time-container');
	var frag = document.createDocumentFragment();
	var groups = {};
	main.forEach(t => (groups[groupOf(t, now)] ||= []).push(t));
	MAIN_ORDER.forEach(g => {if (groups[g]) frag.append(buildGroup(g, groups[g].sort(sortByWake), words, now))});
	var reps = shown.filter(t => !t.opened && t.repeat).sort((a, b) => (a.paused - b.paused) || sortByWake(a, b));
	var hists = shown.filter(t => t.opened);
	if (!twoCols) {
		if (reps.length) frag.append(buildGroup('recurring', reps, words, now));
		if (hists.length) frag.append(buildHistoryGroup(hists, words));
	}
	if (!shown.length) frag.append(buildNoResults());
	container.replaceChildren(frag);

	var cols = document.getElementById('cols'), aside = document.getElementById('aside');
	cols.classList.toggle('one', !twoCols);
	aside.classList.toggle('hidden', !twoCols);
	if (twoCols) renderAside(reps, hist);
	else aside.replaceChildren();

	renderFooter(asleep.length > 0, hist.length > 0);
	observer.observe();

	if (focusKey) {
		var again = document.querySelector(`[data-fk="${CSS.escape(focusKey)}"]`);
		if (again) again.focus({preventScroll: true});
	}
}

function renderHead(asleep, hist, now) {
	var next = asleep.filter(t => !t.paused && !t.startUp && t.wakeUpTime > now).sort(sortByWake)[0];
	var lab = document.getElementById('next-lab'), el = document.getElementById('next');
	if (next) {
		var d = dayjs(next.wakeUpTime);
		lab.textContent = t('nap_next_back') + (d.isSame(dayjs(), 'd') ? '' : ' · ' + (d.isSame(dayjs().add(1, 'd'), 'd') ? t('nap_next_tomorrow') : dayLabel(next.wakeUpTime, false)));
		el.innerHTML = `${tmHTML(next.wakeUpTime)}<div class="next-t"><b></b><span></span></div>`;
		el.querySelector('b').textContent = displayTitle(next);
		el.querySelector('b').title = next.title || '';
		el.querySelector('.next-t span').textContent = `${next.tabs ? kindName(next) : getSite(next.url) || ''} · ${relText(next.wakeUpTime)}`;
	} else {
		lab.textContent = t('nap_next_back');
		el.innerHTML = `<div class="next-t none"><b></b><span></span></div>`;
		var startup = asleep.some(t => t.startUp && !t.paused);
		el.querySelector('b').textContent = startup ? t('nap_next_startup_title', getBrowserName()) : t('nap_next_none');
		el.querySelector('span').textContent = startup ? t('nap_next_startup_text') : t('nap_next_none_text');
	}
	var today = dayjs(), due = asleep.filter(t => !t.repeat && !t.startUp && t.wakeUpTime <= now).length;
	var backToday = asleep.filter(t => !t.paused && !t.startUp && t.wakeUpTime > now && dayjs(t.wakeUpTime).isSame(today, 'd')).length;
	var stat = (n, label, cls = '') => `<div class="${cls}"><b>${n}</b>${escapeHTML(label)}</div>`;
	document.getElementById('stats').innerHTML = (due ? stat(due, tn('nap_stat_due', due), 'due') : '') + stat(asleep.length, tn('nap_stat_snoozed', asleep.length))
		+ stat(backToday, tn('nap_stat_back_today', backToday)) + stat(hist.length, tn('nap_stat_history', hist.length));
}

// The overview rail: every sleeping entry as a chip; search dims the chips it doesn't match
function renderOverview(shownIds) {
	var box = document.getElementById('overview');
	if (box.classList.contains('hidden')) return;
	if (!shownIds) shownIds = new Set(visibleEntries(napSearchWords(SEARCH_QUERY)).map(t => t.id));
	var tabs = sleeping(CACHED_TABS).filter(t => !t.paused), now = dayjs();
	var width = Math.max(box.clientWidth, 240);
	var rail = renderRail(box, {tabs, now, width, onChipClick: items => reveal(items.map(t => t.id))});
	// the same clusters buildRail drew, in the same order, to know which entries each chip holds
	var last = Math.max(0, ...tabs.filter(t => !t.startUp).map(t => t.wakeUpTime || 0));
	var segs = railSegments(now, last);
	var clusters = railCluster(tabs.map(t => ({x: t.startUp ? 0 : railX(t.wakeUpTime, segs), t})), width);
	var chips = rail.querySelectorAll('.rail-chip');
	clusters.forEach((c, i) => {
		if (!chips[i]) return;
		var hit = c.items.some(it => shownIds.has(it.t.id));
		chips[i].classList.toggle('dim', isFiltering() && !hit);
	});
}

function renderFilterCounts(asleep, hist, shown, filtering) {
	var counts = {sleeping: asleep.length, repeating: asleep.filter(t => t.repeat).length, windows: CACHED_TABS.filter(t => t.tabs).length, history: hist.length};
	document.querySelectorAll('.filters .filter[data-filter]').forEach(b => {
		b.querySelector('small').textContent = counts[b.dataset.filter];
		var on = FILTER.type === b.dataset.filter;
		b.classList.toggle('on', on);
		b.classList.toggle('active', on);
		b.setAttribute('aria-pressed', on);
	});
	var siteButton = document.querySelector('.filters .site-filter');
	siteButton.classList.toggle('hidden', !FILTER.site);
	siteButton.querySelector('span').textContent = FILTER.site || '';
	if (FILTER.site) {
		var img = siteButton.querySelector('img');
		delete img.dataset.failed;
		img.src = getFaviconUrl('https://' + FILTER.site);
		siteButton.setAttribute('aria-label', t('nap_site_filter_label', FILTER.site));
	}
	document.getElementById('site-hint').classList.toggle('hidden', !!FILTER.site || filtering);
	document.getElementById('count').textContent = filtering ? t('nap_showing', shown.length, CACHED_TABS.length) : '';
}

function renderFooter(hasSleeping, hasHistory) {
	document.getElementById('api-message').classList.toggle('hidden', !hasSleeping);
	var msg = document.getElementById('history-message');
	msg.classList.toggle('hidden', !hasHistory);
	msg.innerHTML = historyKeptHTML();
	document.querySelector('.nap-foot .keys').classList.toggle('hidden', CACHED_TABS.length < 2);
}
// "Never" is stored as 99999 days
function historyKeptHTML() {
	var days = HISTORY && HISTORY > 0 ? HISTORY : 30;
	var kept = days >= 99999 ? t('nap_history_forever') : tn('nap_history_days', days);
	return `${escapeHTML(kept)} <a id="historyHref" href="./settings.html#history">${escapeHTML(t('nap_history_change'))}</a>`;
}

/*	BUILDING BLOCKS 	*/
function el(tag, attrs = {}, ...children) {
	var e = document.createElement(tag);
	Object.entries(attrs).forEach(([k, v]) => {
		if (v === undefined || v === null || v === false) return;
		if (k === 'html') e.innerHTML = v;
		else if (k === 'text') e.textContent = v;
		else if (k === 'class') e.className = v;
		else if (k.startsWith('data-') || k.startsWith('aria-') || ['role', 'title', 'href', 'target', 'rel', 'type', 'tabindex', 'style', 'alt'].includes(k)) e.setAttribute(k, v);
		else e[k] = v;
	});
	e.append(...children.filter(c => c !== null && c !== undefined && c !== ''));
	return e;
}
var icon = (path, cls = '') => el('i', {class: `ic ${cls}`, style: `--i:url(../icons/${path}.svg)`, 'aria-hidden': 'true'});
function iconButton(act, path, label, id, extra = {}) {
	return el('button', Object.assign({class: 'ibtn', type: 'button', 'data-act': act, 'data-id': id, 'aria-label': label, title: label, 'data-fk': `${act}|${id}`}, extra), icon(path));
}
function favicon(url, cls = 'fav') {
	var site = getSite(url);
	var img = el('img', {class: `${cls} lozad`, alt: '', src: '../icons/transparent.png'});
	img.setAttribute('data-src', getFaviconUrl(url));
	if (!site) return img;
	return el('button', {class: 'fav-btn', type: 'button', tabindex: '-1', 'data-act': 'site', 'data-site': site, title: t('nap_site_only', site), 'aria-label': t('nap_site_only', site)}, img);
}

// One entry as a tab-shaped card: icon, title, meta line, relative time, actions
function buildCard(tab, {variant = 'row', words = [], showRel = true, fold = null} = {}) {
	var ids = fold ? fold.map(f => f.id) : [tab.id];
	var card = el('div', {class: `card${variant === 'row' || variant === 'stacked' ? ' tab-shape' : ''} card-${variant}`, 'data-id': tab.id});
	var expanded = tab.tabs && (EXPANDED.has(tab.id) || searchHitsInside(tab, words));
	var title, lead;
	if (tab.tabs) {
		lead = el('button', {class: 'win-toggle', type: 'button', 'data-act': 'toggle', 'data-id': tab.id, tabindex: '-1', 'aria-label': expanded ? t('nap_hide_tabs') : t('nap_show_tabs'), 'aria-expanded': String(!!expanded)}, icon(tab.selection ? 'choices/selection' : 'choices/window', 'win-ic'), icon('dropdown', 'chev'));
		title = el('button', {class: 'tab-name', type: 'button', 'data-act': 'toggle', 'data-id': tab.id, 'data-result': '', 'data-fk': `title|${tab.id}`, title: `${tab.title || ''}\n${expanded ? tn('nap_hide_its_tabs', tab.tabs.length) : tn('nap_show_its_tabs', tab.tabs.length)}`, 'aria-expanded': String(!!expanded)});
	} else {
		lead = favicon(tab.url);
		title = el('a', {class: 'tab-name', href: tab.url, target: '_blank', rel: 'noopener', 'data-result': '', 'data-fk': `title|${tab.id}`, title: `${tab.title || tab.url}\n${t('nap_opens_without')}`});
	}
	setHighlighted(title, displayTitle(tab), words);
	var meta;
	if (variant === 'hist') {
		meta = fold && fold.length > 1 ? tn('nap_hist_times', fold.length, timeText(tab.opened)) : tab.deleted ? t('nap_hist_removed') : tab.opened < tab.wakeUpTime ? t('nap_hist_early') : t('nap_hist_back');
	} else if (variant === 'mini' && tab.opened) {
		var when = whenText(tab.opened);
		meta = tab.deleted ? t('nap_mini_removed', when) : tab.opened < tab.wakeUpTime ? t('nap_mini_early', when) : t('nap_mini_back', when);
	} else if (tab.repeat) {
		meta = `${repeatLabel(tab)} · ${tab.paused ? t('nap_paused') : tab.startUp ? t('nap_next_startup') : dayjs(tab.wakeUpTime).isSame(dayjs(), 'd') ? t('nap_next_at', timeText(tab.wakeUpTime)) : t('nap_next_day', dayLabel(tab.wakeUpTime, false))}${syncText(tab)}`;
	} else meta = metaText(tab);
	var ti = el('div', {class: 'ti'}, title, el('span', {class: 'meta', text: meta}));
	// the narrow Repeating list: the schedule already has the time, so the next one only needs its day ("next today", "next Wed 16")
	if (tab.repeat && variant === 'mini') ti.querySelector('.meta').innerHTML = `<span class="rp">${esc(repeatLabel(tab))}</span> · ${esc(tab.paused ? t('nap_paused') : tab.startUp ? t('nap_next_startup') : dayjs(tab.wakeUpTime).isSame(dayjs(), 'd') ? t('nap_next_today') : t('nap_next_day', dayLabel(tab.wakeUpTime, true)))}`;
	var count = fold && fold.length > 1 ? el('span', {class: 'cnt', text: `${fold.length}×`}) : null;
	var rel = showRel && !tab.opened && !tab.startUp && !tab.paused ? el('span', {class: 'rel', text: relText(tab.wakeUpTime)}) : null;
	var acts = el('div', {class: 'acts'});
	if (tab.opened) {
		acts.append(
			iconButton('again', 'snooze-again', t('nap_act_again'), tab.id),
			iconButton('erase', 'close', fold && fold.length > 1 ? tn('nap_act_erase_these', fold.length) : t('nap_act_erase'), tab.id, {'data-ids': ids.join(',')}));
	} else {
		acts.append(
			iconButton('open', 'sun', tab.repeat ? t('nap_act_open_repeating') : t('nap_act_open'), tab.id),
			iconButton('menu', 'menu', t('nap_more_actions'), tab.id, {'aria-haspopup': 'menu', 'aria-expanded': 'false'}),
			iconButton('remove', 'close', t('nap_act_remove'), tab.id));
	}
	var head = el('div', {class: 'card-h'}, lead, ti, count, rel, acts);
	card.append(head);
	if (tab.tabs) {
		card.classList.add('win');
		card.classList.toggle('open', !!expanded);
		if (expanded) card.append(buildStrip(tab, words));
	}
	return card;
}

// In a window or selection, list only the tabs that match (the chosen site, or the search words)
function searchHitsInside(t, words) {
	if (!t.tabs) return false;
	var index = getSearchIndex(t);
	if (FILTER.site) return index.tabHosts.includes(FILTER.site);
	return words.length > 0 && index.tabs.some(lt => words.some(w => lt.includes(w)));
}
function buildStrip(t, words) {
	var index = getSearchIndex(t);
	var hits = t.tabs.map((lt, i) => FILTER.site ? index.tabHosts[i] === FILTER.site : words.length > 0 && words.some(w => index.tabs[i] && index.tabs[i].includes(w)));
	var anyHit = hits.some(Boolean);
	var strip = el('div', {class: 'win-strip tabs'});
	t.tabs.forEach((lt, i) => {
		if (anyHit && !hits[i]) return;
		var a = el('a', {class: 'tab-name', href: lt.url, target: '_blank', rel: 'noopener', 'data-result': '', 'data-fk': `tab|${t.id}|${i}`, title: lt.title || lt.url});
		setHighlighted(a, cleanTitle(lt), anyHit ? words : []);
		strip.append(el('div', {class: 'little-tab tab-shape'}, favicon(lt.url, 'fav little-icon'), a));
	});
	if (anyHit && hits.filter(Boolean).length < t.tabs.length) strip.append(el('span', {class: 'strip-more', text: tn('nap_other_tabs', t.tabs.length - hits.filter(Boolean).length)}));
	return strip;
}

function setHighlighted(node, text, words) {
	node.dataset.text = text;
	var parts = (words || []).filter(w => !w.includes('_')).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	if (!parts.length) return node.textContent = text;
	var fragment = document.createDocumentFragment();
	text.split(new RegExp(`(${parts.join('|')})`, 'gi')).forEach((piece, i) => {
		if (piece) fragment.append(i % 2 ? el('mark', {text: piece}) : piece);
	});
	node.replaceChildren(fragment);
}
// kept for other callers: highlight words in an element's text
function highlightWords(node, words) {
	if (node) setHighlighted(node, node.dataset.text ?? node.textContent, words);
}

function groupHeader(id, name, date, entries, {action = null, actionLabel = '', due = false} = {}) {
	var collapsed = COLLAPSED.includes(id) && !isFiltering();
	var h = el('div', {class: `grp-h${due ? ' due' : ''}`},
		el('h2', {class: 'time-name'},
			el('button', {class: 'grp-toggle', type: 'button', 'data-act': 'collapse', 'data-group': id, 'aria-expanded': String(!collapsed), 'data-fk': `collapse|${id}`, title: collapsed ? t('nap_group_show') : t('nap_group_hide')},
				el('span', {text: name}), date ? el('small', {text: date}) : null, el('span', {class: 'n', text: entries.length}), icon(collapsed ? 'expand' : 'collapse', 'chev'))));
	if (action && !collapsed) h.append(el('button', {class: 'act time-action', type: 'button', 'data-act': action, 'data-group': id, 'data-ids': entries.map(t => t.id).join(','), 'data-fk': `${action}|${id}`},
		icon(action === 'clear' ? 'close' : 'sun'), el('span', {text: actionLabel})));
	return h;
}

function buildGroup(id, entries, words, now) {
	var group = el('section', {class: `time-group grp ${id}`, id, 'aria-label': groupName(id)});
	var date = id === 'today' ? dayjs(now).format(t('nap_fmt_day')) : id === 'tomorrow' ? dayjs(now).add(1, 'd').format(t('nap_fmt_day')) : id === 'due' ? t('nap_due_note') : '';
	var n = entries.length;
	var action = id === 'due' || n > 1 ? 'all' : null;
	group.append(groupHeader(id, groupName(id), date, entries, {action, actionLabel: id === 'due' && n === 1 ? t('nap_open_it_now') : tn('nap_open_all', n), due: id === 'due'}));
	var collapsed = COLLAPSED.includes(id) && !isFiltering();
	group.classList.toggle('group-collapsed', collapsed);
	if (collapsed) return group;

	if (id === 'today') group.append(el('div', {class: 'nowline', 'aria-hidden': 'true', html: `${tmHTML(now)}<span class="dot"></span><span class="ln"></span>`}));
	var searching = isFiltering();
	if (id === 'later' && n >= TAIL_FROM && !searching) {
		group.append(buildTail(entries));
		if (!TAIL_OPEN) return group;
	}
	if (id === 'recurring' || id === 'next_startup') {
		entries.forEach(t => group.append(buildRow([t], {groupId: id, words, dayShown: id === 'recurring' && !t.paused && !t.startUp})));
		return group;
	}
	var lastDay = '', showDays = ['due', 'this_week', 'next_week', 'later'].includes(id);
	blocksOf(entries).forEach(b => {
		var day = dayjs(b[0].wakeUpTime).format('YYYYMMDD');
		var dayShown = showDays && day !== lastDay && !(id === 'due' && dayjs(b[0].wakeUpTime).isSame(dayjs(), 'd'));
		lastDay = day;
		group.append(buildRow(b, {groupId: id, words, dayShown}));
	});
	return group;
}

// A row on the timeline: the time once on the left, then one card, or a stack of cards that share the minute
function buildRow(block, {groupId, words, dayShown}) {
	var tab = block[0], key = `${groupId}:${Math.floor(tab.wakeUpTime / 60000)}`;
	var past = !tab.repeat && !tab.startUp && tab.wakeUpTime <= Date.now();
	var row = el('div', {class: `row${block.length > 1 ? ' blk' : ''}${tab.tabs ? ' win' : ''}${past ? ' past' : ''}${tab.repeat ? ' rep' : ''}${tab.paused ? ' paused' : ''}`, 'data-id': block.length === 1 ? tab.id : null});
	var when = el('div', {class: 'when'});
	if (tab.startUp) when.append(el('span', {class: 'launch', text: tab.repeat ? t('nap_every_launch') : t('nap_next_launch')}));
	else if (tab.paused) when.append(el('span', {class: 'launch', text: t('nap_paused')}));
	else {
		if (dayShown) when.append(el('span', {class: 'dd', text: dayLabel(tab.wakeUpTime)}));
		when.insertAdjacentHTML('beforeend', tmHTML(tab.wakeUpTime));
	}
	if (block.length > 1) when.append(el('span', {class: 'n', text: tn('nap_n_tabs', block.length)}));
	var base = el('div', {class: 'base'});
	if (block.length > 1) {
		var open = MORE.has(key) || isFiltering() || block.length <= BLOCK_SHOWN + 1;
		var stack = el('div', {class: 'stack'});
		(open ? block : block.slice(0, BLOCK_SHOWN)).forEach(e => stack.append(buildCard(e, {variant: 'stacked', words, showRel: false})));
		if (!open) stack.append(el('button', {class: 'showmore', type: 'button', 'data-act': 'more', 'data-key': key, 'data-fk': `more|${key}`, text: tn('nap_show_more', block.length - BLOCK_SHOWN)}));
		base.append(stack);
		var rel = !past ? el('span', {class: 'rel blk-rel', text: relText(tab.wakeUpTime)}) : null;
		if (rel) when.append(rel);
	} else base.append(buildCard(tab, {variant: 'row', words}));
	row.append(when, el('div', {class: 'node'}), base);
	return row;
}

// "Later", folded into one counted calendar strip
function buildTail(entries) {
	var a = dayjs(entries[0].wakeUpTime).startOf('d'), z = dayjs(entries[entries.length - 1].wakeUpTime).startOf('d');
	// one bar a day for up to 45 days, then a week, then a month
	var span = z.diff(a, 'd'), unit = span > 180 ? 'M' : span > 45 ? 'w' : 'd', buckets = [];
	for (var d = a.startOf(unit); !d.isAfter(z); d = d.add(1, unit)) {
		var end = d.add(1, unit).valueOf();
		buckets.push({d, n: entries.filter(t => t.wakeUpTime >= d.valueOf() && t.wakeUpTime < end).length});
	}
	var max = Math.max(...buckets.map(b => b.n));
	var cal = el('div', {class: 'cal', style: `--n:${buckets.length}`, 'aria-hidden': 'true'});
	buckets.forEach(b => {
		var label = b.d.format(unit === 'M' ? 'MMM' : unit === 'w' ? t('nap_fmt_date') : 'D');
		var name = unit === 'M' ? b.d.format(t('nap_fmt_month_year')) : unit === 'w' ? t('nap_week_of', b.d.format(t('nap_fmt_day'))) : b.d.format(t('nap_fmt_day'));
		cal.append(el('div', {class: unit === 'd' && [0, 6].includes(b.d.day()) ? 'we' : '', title: tn('nap_cal_title', b.n, name)},
			el('i', {class: b.n ? '' : 'z', style: b.n ? `height:${8 + b.n / max * 34}px` : null}), el('b', {text: label})));
	});
	var day = d => d.format(d.year() === dayjs().year() ? t('nap_fmt_day') : t('nap_fmt_date_year'));
	return el('div', {class: 'tail'},
		el('div', {class: 'tl2'}, el('span', {}, tNodes('nap_tail_summary', el('b', {text: tn('nap_n_tabs', entries.length)}), day(a), day(z))),
			el('button', {type: 'button', 'data-act': 'tail', 'aria-expanded': String(TAIL_OPEN), 'data-fk': 'tail', text: TAIL_OPEN ? t('nap_tail_collapse') : t('nap_tail_show_all')})),
		cal);
}

function buildHistoryGroup(entries, words) {
	var group = el('section', {class: 'time-group grp history', id: 'history', 'aria-label': groupName('history')});
	group.append(groupHeader('history', groupName('history'), '', entries, {action: entries.length > 1 ? 'clear' : null, actionLabel: t('nap_clear_history')}));
	var collapsed = COLLAPSED.includes('history') && !isFiltering();
	group.classList.toggle('group-collapsed', collapsed);
	if (collapsed) return group;
	historyDays(entries).forEach(d => {
		var pages = d.rows.size;
		group.append(el('div', {class: 'hday'}, el('h3', {}, el('span', {text: dayjs(d.day).isSame(dayjs(), 'd') ? t('nap_day_today') : dayjs(d.day).isSame(dayjs().subtract(1, 'd'), 'd') ? t('nap_day_yesterday') : dayLabel(d.day, false)}),
			el('small', {text: `${d.count}${pages < d.count ? ` · ${tn('nap_pages', pages)}` : ''}`}))));
		d.rows.forEach(fold => {
			var t = fold[0];
			var row = el('div', {class: `row hist${t.tabs ? ' win' : ''}`, 'data-id': t.id});
			row.append(el('div', {class: 'when', html: tmHTML(t.opened)}), el('div', {class: 'node'}), el('div', {class: 'base'}, buildCard(t, {variant: 'hist', words, fold})));
			group.append(row);
		});
	});
	return group;
}

function renderAside(reps, hist) {
	var aside = document.getElementById('aside');
	var frag = document.createDocumentFragment();
	if (reps.length) {
		var blk = el('section', {class: 'blk2', id: 'recurring', 'aria-label': groupName('recurring')}, el('h2', {}, el('span', {text: groupName('recurring')}), el('small', {text: reps.length})));
		reps.forEach(t => blk.append(buildCard(t, {variant: 'mini', showRel: false})));
		frag.append(blk);
	}
	if (hist.length) {
		var recent = hist.slice().sort((a, b) => b.opened - a.opened).slice(0, 4);
		var hb = el('section', {class: 'blk2', 'aria-label': t('nap_back_already')}, el('h2', {}, el('span', {text: t('nap_back_already')}), el('small', {text: hist.length})));
		recent.forEach(t => hb.append(buildCard(t, {variant: 'mini', showRel: false})));
		var small = el('p', {class: 'small', html: historyKeptHTML()});
		small.append(' ', el('button', {type: 'button', class: 'link', 'data-act': 'see-history', 'data-fk': 'see-history', text: hist.length > recent.length ? tn('nap_see_all', hist.length) : t('nap_see_history')}));
		hb.append(small);
		frag.append(hb);
	}
	aside.replaceChildren(frag);
}

function buildNoResults() {
	var p = el('div', {class: 'no-results', id: 'no-tabs'});
	if (SEARCH_QUERY) {
		p.append(el('p', {text: t('nap_no_match', SEARCH_QUERY)}), el('button', {type: 'button', class: 'link', 'data-act': 'clear-search', 'data-fk': 'clear-search', text: t('nap_clear_search')}));
	} else {
		p.append(el('p', {text: t('nap_no_filter_match')}), el('button', {type: 'button', class: 'link', 'data-act': 'clear-filters', 'data-fk': 'clear-filters', text: t('nap_show_everything')}));
	}
	return p;
}

function renderEmpty() {
	var railBox = document.getElementById('empty-rail');
	var target = dayjs().add(1, 'd').startOf('d').hour(9).valueOf();
	var rail = buildRail({tabs: [], target, label: t('nap_empty_flag'), width: Math.min(640, Math.max(railBox.clientWidth || 640, 260))});
	railBox.replaceChildren(rail);
	var firefox = getBrowser() === 'firefox';
	var steps = [
		firefox ? [t('nap_step_find'), t('nap_step_find_text')] : [t('nap_step_pin'), t('nap_step_pin_text')],
		[t('nap_step_snooze'), t('nap_step_snooze_text')],
		[t('nap_step_menu'), t('nap_step_menu_text')]];
	document.getElementById('steps').replaceChildren(...steps.map(([b, s]) => el('div', {}, el('b', {text: b}), s)));
}

/*	SEARCH 	*/
function performSearch(query = SEARCH_QUERY) {
	SEARCH_QUERY = query.trim();
	render();
}

// "/" or Ctrl+F jump to the search box; Up and Down move through the results; Enter opens one; Escape clears the search
function setUpSearchKeys(search) {
	document.addEventListener('keydown', e => {
		var active = document.activeElement;
		var typing = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
		var modalOpen = document.querySelector('.popup-overlay.open');
		var menuOpen = !document.getElementById('menu').classList.contains('hidden');
		if (modalOpen || menuOpen) return;
		if (!search.disabled && ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'))) {
			e.preventDefault();
			search.focus();
			search.select();
			return;
		}
		var results = getSearchResults(), current = results.indexOf(active);
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (active !== search && current === -1) return;
			e.preventDefault();
			var next = active === search ? (e.key === 'ArrowDown' ? 0 : -1) : current + (e.key === 'ArrowDown' ? 1 : -1);
			if (next < 0) return selectSearchResult(null, search);
			if (next < results.length) selectSearchResult(results[next]);
		}
		if (e.key === 'Escape' && (active === search || current > -1 || (active && active.closest('.filters')))) {
			// first clear the words, then the filters
			if (search.value) {
				search.value = '';
				performSearch('');
			} else if (FILTER.type || FILTER.site) {
				setFilter({type: null, site: null});
			}
			selectSearchResult(null, search);
		}
		if (e.key === 'Enter' && active === search) {
			e.preventDefault();
			if (results[0]) selectSearchResult(results[0]);
		}
	});
	document.addEventListener('focusin', e => {if (!e.target.closest || !e.target.closest('.kf')) clearSearchSelection()});
}
// the titles of shown entries, and the shown tabs inside open windows, in page order
function getSearchResults() {
	return Array.from(document.querySelectorAll('#cols [data-result]')).filter(n => n.offsetParent !== null);
}
function selectSearchResult(node, fallback) {
	clearSearchSelection();
	if (!node) return fallback && fallback.focus();
	(node.closest('.little-tab') || node.closest('.card')).classList.add('kf', 'search-current');
	node.focus({preventScroll: true});
	node.scrollIntoView({block: 'nearest'});
}
function clearSearchSelection() {
	document.querySelectorAll('.kf').forEach(n => n.classList.remove('kf', 'search-current'));
}

/*	FILTERS 	*/
function setUpFilters() {
	document.querySelectorAll('.filters .filter[data-filter]').forEach(b => b.addEventListener('click', _ => {
		setFilter({type: FILTER.type === b.dataset.filter ? null : b.dataset.filter});
	}));
	document.querySelector('.filters .site-filter').addEventListener('click', _ => setFilter({site: null}));
	document.querySelectorAll('#density [data-density]').forEach(b => b.addEventListener('click', _ => {
		DENSITY = b.dataset.density;
		try {localStorage.setItem('napDensity', DENSITY)} catch (e) {}
		render();
	}));
}
function setFilter(change) {
	Object.assign(FILTER, change);
	render();
}

/*	ACTIONS 	*/
var findTab = id => CACHED_TABS.find(t => t.id === id);
function setUpActions() {
	document.addEventListener('click', async e => {
		var b = e.target.closest('[data-act]');
		if (!b || b.closest('#menu')) return;
		var id = b.dataset.id, act = b.dataset.act, ids = (b.dataset.ids || '').split(',').filter(Boolean);
		if (act === 'site') {
			e.preventDefault();
			setFilter({site: FILTER.site === b.dataset.site ? null : b.dataset.site});
			window.scrollTo({top: 0, behavior: 'smooth'});
		}
		if (act === 'toggle') {
			EXPANDED.has(id) ? EXPANDED.delete(id) : EXPANDED.add(id);
			render();
		}
		if (act === 'open') await wakeUpTabsAbruptly([id]);
		if (act === 'remove') await sendTabsToHistory([id]);
		if (act === 'menu') openMenu(b, findTab(id));
		if (act === 'again') openPopupModal(id, 'edit', imageMissing(b));
		if (act === 'erase') await removeTabsFromHistory(ids.length ? ids : [id]);
		if (act === 'all') await wakeUpTabsAbruptly(ids);
		if (act === 'clear') await removeTabsFromHistory(ids);
		if (act === 'more') {MORE.add(b.dataset.key); render()}
		if (act === 'tail') {TAIL_OPEN = !TAIL_OPEN; render()}
		if (act === 'see-history') {setFilter({type: 'history'}); window.scrollTo({top: 0, behavior: 'smooth'})}
		if (act === 'clear-search') {document.getElementById('search').value = ''; performSearch(''); document.getElementById('search').focus()}
		if (act === 'clear-filters') setFilter({type: null, site: null});
		if (act === 'collapse') toggleGroup(b.dataset.group);
	});
	// Enter on a window's title opens or closes it (keydown, so the Enter that jumps here from the search box doesn't also toggle it)
}
var imageMissing = node => {
	var img = node.closest('.card') && node.closest('.card').querySelector('img.fav');
	return !img || img.dataset.failed === 'true';
};

async function toggleGroup(id) {
	if (isFiltering()) return;
	COLLAPSED = COLLAPSED.includes(id) ? COLLAPSED.filter(g => g !== id) : COLLAPSED.concat(id);
	render();
	await saveOption('napCollapsed', COLLAPSED);
}

// Clicking a chip on the rail scrolls to its entries and marks them
function reveal(ids) {
	var entries = ids.map(findTab).filter(Boolean);
	if (!entries.length) return;
	var words = napSearchWords(SEARCH_QUERY);
	if (isFiltering() && !entries.some(e => matchesFilter(e) && matchesSearch(e, words))) {
		SEARCH_QUERY = '';
		document.getElementById('search').value = '';
		Object.assign(FILTER, {type: null, site: null});
	}
	var now = Date.now();
	entries.forEach(t => {
		var g = groupOf(t, now);
		if (g === 'later') TAIL_OPEN = true;
		COLLAPSED = COLLAPSED.filter(c => c !== g);
		if (!t.repeat && !t.startUp) MORE.add(`${g}:${Math.floor(t.wakeUpTime / 60000)}`);
	});
	render();
	var cards = ids.map(id => document.querySelector(`#cols .card[data-id="${CSS.escape(id)}"]`)).filter(Boolean);
	if (!cards.length) return;
	cards[0].scrollIntoView({block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
	cards.forEach(c => {
		c.classList.remove('flash');
		void c.offsetWidth;
		c.classList.add('flash');
		setTimeout(_ => c.classList.remove('flash'), 1800);
	});
	var link = cards[0].querySelector('[data-result]');
	if (link) link.focus({preventScroll: true});
}

/*	MENU 	*/
function openMenu(button, tab) {
	if (!tab) return;
	closeOverflows();
	var menu = document.getElementById('menu');
	var item = (label, path, fn) => {
		var b = el('button', {type: 'button', role: 'menuitem', class: 'overflow-menu-item', tabindex: '-1'}, icon(path), el('span', {text: label}));
		b.addEventListener('click', _ => {closeOverflows(); fn()});
		return b;
	};
	var items = [
		item(t('nap_menu_edit'), 'choices/custom', _ => openPopupModal(tab.id, 'edit', imageMissing(button))),
		item(t('nap_menu_duplicate'), 'snooze-again', _ => openPopupModal(tab.id, 'clone', imageMissing(button)))];
	if (tab.repeat) items.push(tab.paused ? item(t('nap_menu_resume'), 'repeat', _ => togglePause(tab, 'resume')) : item(t('nap_menu_pause'), 'repeat', _ => togglePause(tab, 'pause')));
	menu.replaceChildren(...items);
	menu.classList.remove('hidden');
	button.setAttribute('aria-expanded', 'true');
	menu._button = button;
	var r = button.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
	var top = r.bottom + 6 + mh > window.innerHeight ? r.top - mh - 6 : r.bottom + 6;
	menu.style.top = Math.max(8, top) + 'px';
	// lined up with the button's end: its right edge, or its left edge right to left
	var rtl = getComputedStyle(button).direction === 'rtl';
	menu.style.left = Math.max(8, Math.min(rtl ? r.left : r.right - mw, window.innerWidth - mw - 8)) + 'px';
	items[0].focus();
	menu.onkeydown = e => {
		var list = Array.from(menu.querySelectorAll('[role="menuitem"]')), i = list.indexOf(document.activeElement);
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
		}
		if (e.key === 'Home') {e.preventDefault(); list[0].focus()}
		if (e.key === 'End') {e.preventDefault(); list[list.length - 1].focus()}
		if (e.key === 'Escape') {e.preventDefault(); closeOverflows(true)}
		if (e.key === 'Tab') closeOverflows();
	};
	setTimeout(_ => document.addEventListener('pointerdown', menuOutside), 0);
	window.addEventListener('scroll', closeOnScroll, {passive: true});
}
var menuOutside = e => {if (!e.target.closest('#menu')) closeOverflows()};
var closeOnScroll = _ => closeOverflows();
function closeOverflows(returnFocus) {
	var menu = document.getElementById('menu');
	if (menu.classList.contains('hidden')) return;
	menu.classList.add('hidden');
	document.removeEventListener('pointerdown', menuOutside);
	window.removeEventListener('scroll', closeOnScroll);
	var button = menu._button;
	if (button) {
		button.setAttribute('aria-expanded', 'false');
		if (returnFocus && document.body.contains(button)) button.focus();
	}
}
// kept for older callers
var openOverflowForDiv = div => {var b = div.querySelector('[data-act="menu"]'); if (b) openMenu(b, findTab(div.dataset.id))};

/*	EDIT AND DUPLICATE: popup.html in a dialog. popup.js calls resizePopupIframe, deleteTabFromDiv,
	closePopupModal and closeModalOnOutsideClick on this page. */
function openPopupModal(tabId, type, imgMissing) {
	// focus goes back where it was: the menu's button when it came from the menu
	var menu = document.getElementById('menu'), from = menu.contains(document.activeElement) || !menu.classList.contains('hidden') ? menu._button : document.activeElement;
	closeOverflows();
	var overlay = document.querySelector('body > .popup-overlay');
	overlay.replaceChildren();
	overlay._returnFocus = from && from.dataset ? from.dataset.fk : null;
	var iframe = document.createElement('iframe');
	iframe.setAttribute('tabIndex', '-1');
	iframe.title = type === 'clone' ? t('nap_menu_duplicate') : t('nap_change_time');
	iframe.src = './popup.html?type=' + type + '&tabId=' + tabId + (imgMissing ? '&noImg=true' : '');
	iframe.setAttribute('scrolling', 'no');
	overlay.append(iframe);
	overlay.classList.add('open');
	setTimeout(_ => {try {iframe.contentWindow.focus()} catch (e) {}}, 200);
	bsf.freeze();
	overlay.addEventListener('click', closeModalOnOutsideClick);
	document.addEventListener('keyup', closeModalOnOutsideClick);
}
function deleteTabFromDiv(tabId) {
	document.querySelectorAll(`#cols [data-id="${CSS.escape(tabId)}"]`).forEach(n => n.classList.add('leaving'));
}
function closeModalOnOutsideClick(e) {
	if (e.keyCode && e.keyCode === 27) {
		closePopupModal();
		closeOverflows();
	}
	if (e.target && e.target.classList && e.target.classList.contains('popup-overlay')) closePopupModal();
}
// the dialog takes the size of the popup inside it
function resizePopupIframe() {
	var frame = document.querySelector('body > .popup-overlay > iframe');
	if (!frame) return;
	try {
		var doc = frame.contentWindow.document;
		var width = Math.max(doc.body.scrollWidth, doc.body.offsetWidth);
		if (width) frame.style.width = Math.min(width, window.innerWidth - 32) + 'px';
		frame.style.height = Math.min(doc.documentElement.scrollHeight, window.innerHeight - 32) + 'px';
	} catch (e) {}
}
function closePopupModal() {
	var overlay = document.querySelector('body > .popup-overlay');
	if (!overlay.classList.contains('open')) return;
	overlay.removeEventListener('click', closeModalOnOutsideClick);
	document.removeEventListener('keyup', closeModalOnOutsideClick);
	overlay.classList.remove('open');
	if (overlay.querySelector('iframe')) overlay.querySelector('iframe').remove();
	bsf.unfreeze();
	render();
	var back = overlay._returnFocus && document.querySelector(`[data-fk="${CSS.escape(overlay._returnFocus)}"]`);
	if (back) back.focus({preventScroll: true});
}

/*	CHANGES 	*/
async function togglePause(t, state) {
	t.paused = state === 'pause';
	if (state === 'resume') t.wakeUpTime = await calculateNextSnoozeTime(t.repeat);
	await saveTab(t);
	closeOverflows();
	render();
}

async function wakeUpTabsAbruptly(ids) {
	if (!ids || !ids.length) return;
	CACHED_TABS.filter(t => ids.includes(t.id) && !t.repeat).forEach(t => t.opened = dayjs().valueOf());
	sendMessage({logOptions: ['manually', ids]});
	await saveTabs(CACHED_TABS);
	render();
	for (var t of CACHED_TABS.filter(n => ids.includes(n.id))) {
		t.tabs && t.tabs.length ? (t.selection ? await openSelection(t) : await openWindow(t)) : await openTab(t);
	}
}

async function sendTabsToHistory(ids) {
	if (!ids || !ids.length) return;
	CACHED_TABS.filter(t => ids.includes(t.id)).forEach(t => {
		['startUp', 'paused'].forEach(prop => delete t[prop]);
		t.opened = dayjs().valueOf();
		t.deleted = true;
	});
	sendMessage({logOptions: ['history', ids]});
	await saveTabs(CACHED_TABS);
	render();
}

async function removeTabsFromHistory(ids) {
	if (!ids || !ids.length || (ids.length > 1 && !confirm(tn('nap_confirm_erase', ids.length)))) return;
	var tabs = CACHED_TABS.filter(t => !ids.includes(t.id));
	sendMessage({logOptions: ['delete', ids]});
	await saveTabs(tabs);
	CACHED_TABS = tabs;
	render();
}

/*	UPDATED 	*/
async function checkForUpdates() {
	var p = await new Promise(r => chrome.storage.local.get(['updated'], r));
	if (!p || !p.updated) return;
	var banner = document.getElementById('updated');
	banner.querySelector('#updated-what').textContent = t('nap_updated_to', chrome.runtime.getManifest().version);
	banner.classList.remove('hidden');
	document.getElementById('updated-close').addEventListener('click', closeChangelog);
	document.addEventListener('keyup', closeChangelog);
	await new Promise(r => chrome.storage.local.remove(['updated'], r));
}
function closeChangelog(e) {
	if (e && e.type === 'keyup' && e.keyCode !== 27) return;
	if (e && e.type === 'keyup' && document.querySelector('.popup-overlay.open')) return;
	document.getElementById('updated').classList.add('hidden');
	document.removeEventListener('keyup', closeChangelog);
}

function debounce(fn, ms) {
	var t;
	return (...args) => {clearTimeout(t); t = setTimeout(_ => fn(...args), ms)};
}

var debugMode = pretty => document.querySelectorAll('#cols .card').forEach(c => c.onclick = async _ => console.log(pretty ? await getPrettyTab(c.dataset.id) : await getSnoozedTabs([c.dataset.id])));

window.onload = init;
