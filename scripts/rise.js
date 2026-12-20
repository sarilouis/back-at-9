// The back on time page (html/rise-and-shine.html): the first tab of a window that has come back.
// It says when the window was snoozed and when it came back, and lists its tabs; clicking one goes to it.
async function init() {
	await WEEK_START_READY;	// "Week starts on" decides where weeks begin
	await fetchHourFormat();
	document.querySelector('.nap-room').addEventListener('click', _ => openExtensionTab('/html/nap-room.html'));
	document.getElementById('close-page').addEventListener('click', closeThisPage);

	var found = await fetchTabFromStorage();
	populate(found);
}

async function fetchTabFromStorage() {
	var tabs = await getSnoozedTabs();
	var query = window.location.hash.substring(1);
	if (!query || query.length === 0 || !tabs || tabs.length === 0) return false;

	var found = tabs.find(t => t.id && t.id === query);
	if (!found || !found.tabs || !found.tabs.length || found.tabs.length === 0) return;
	return found;
}

// "2 days 16 hours", "45 minutes": the two largest units; short, "2 d 16 h"
var DURATION_UNITS = [
	[864e5, n => tn('rise_days', n), n => tn('rise_days_short', n)],
	[36e5, n => tn('rise_hours', n), n => tn('rise_hours_short', n)],
	[6e4, n => tn('rise_minutes', n), n => tn('rise_minutes_short', n)],
];
function formatDuration(ms, short) {
	var parts = [];
	for (var [size, long, brief] of DURATION_UNITS) {
		var n = Math.floor(ms / size);
		if (n > 0 || parts.length) {
			if (n > 0) parts.push((short ? brief : long)(n));
			ms -= n * size;
		}
		if (parts.length === 2 || (parts.length && n === 0)) break;
	}
	if (!parts.length) return short ? t('rise_under_a_minute_short') : t('rise_under_a_minute');
	return parts.length === 2 ? t('rise_duration_two_units', ...parts) : parts[0];
}
// "Fri 11 Dec", or "today" and its neighbours, for the headline sentence
var dayForSentence = time => Math.abs(dayjs(time).startOf('d').diff(dayjs().startOf('d'), 'd')) <= 1 ? formatDay(time) : formatDate(time);
// the time, with "am" or "pm" in italics
var clockHtml = time => {
	var text = formatClock(time), m = HOUR_FORMAT === 24 ? '' : dayjs(time).format('a'), i = m ? text.lastIndexOf(' ' + m) : -1;
	if (i < 0) return escapeHTML(text);
	return escapeHTML(text.slice(0, i)) + `<i>${escapeHTML(m)}</i>` + escapeHTML(text.slice(i + 1 + m.length));
};

function populate(found) {
	if (!found || !found.tabs) return setTimeout(_ => window.close(), 1000);
	var startUp = found.startUp || (found.repeat && found.repeat.type === 'startup');
	// a repeating window already has its next time, and isn't marked opened: it came back now
	var backAt = found.opened || (found.repeat ? dayjs().valueOf() : found.wakeUpTime);
	var due = found.wakeUpTime;
	var early = !found.repeat && !startUp && found.opened && found.opened < due - 60e3;
	var late = !found.repeat && !startUp && !early && backAt > due + 10 * 60e3;

	document.getElementById('headline').innerText = early ? t('rise_back_early') : late ? t('rise_back_late') : t('rise_back_on_time');
	var snoozed = t('core_when', dayForSentence(found.timeCreated), formatClock(found.timeCreated));
	var back = startUp ? t('rise_back_at_startup', getBrowserName()) : t('core_when', dayForSentence(backAt), formatClock(backAt));
	var took = formatDuration(Math.max(0, backAt - found.timeCreated));
	var bold = text => Object.assign(document.createElement('b'), {innerText: text});
	var when = document.getElementById('when');
	when.replaceChildren(late
		? tNodes('rise_when_late', bold(snoozed), bold(back), took, t('core_when', dayForSentence(due), formatClock(due)), getBrowserName())
		: tNodes('rise_when', bold(snoozed), bold(back), took));
	when.title = found.title || '';

	document.getElementById('from-day').innerText = t('rise_from_day', dayForSentence(found.timeCreated));
	document.getElementById('from-time').innerHTML = clockHtml(found.timeCreated);
	document.getElementById('to-day').innerText = t('rise_to_day', dayForSentence(backAt));
	document.getElementById('to-time').innerHTML = clockHtml(backAt);
	document.getElementById('took').innerText = formatDuration(Math.max(0, backAt - found.timeCreated), true);

	document.getElementById('count').innerText = tn('rise_tabs_back', found.tabs.length);

	var tabList = document.querySelector('.tab-list');
	tabList.replaceChildren(...found.tabs.map(lt => {
		var tab = Object.assign(document.createElement('button'), {type: 'button', className: 'tab tab-shape'});
		tab.setAttribute('role', 'listitem');
		tab.setAttribute('data-url', lt.url);
		tab.title = lt.title || lt.url;	// long titles are cut off
		tab.setAttribute('aria-label', t('rise_go_to', lt.title || lt.url));
		var icon = Object.assign(document.createElement('img'), {className: 'fav', src: getFaviconUrl(lt.url), alt: ''});
		var text = wrapInDiv('txt',
			Object.assign(document.createElement('span'), {className: 'tab-title', innerText: lt.title || getBetterUrl(lt.url)}),
			Object.assign(document.createElement('span'), {className: 'site', innerText: getSite(lt.url) || getBetterUrl(lt.url)}));
		var go = Object.assign(document.createElement('i'), {className: 'ic go'});
		go.style.setProperty('--i', 'url(../icons/open.svg)');
		go.setAttribute('aria-hidden', 'true');
		tab.append(icon, text, go);
		tab.addEventListener('click', _ => goToTab(tab, lt));
		return tab;
	}));
}

// switch to the browser tab this entry opened as, then close this page
async function goToTab(el, t) {
	var tabsInWindow = await getTabsInWindow();
	if (!tabsInWindow.length) tabsInWindow = [tabsInWindow];
	var found = tabsInWindow.find(tiw => tiw.url === t.url) || tabsInWindow.find(tiw => tiw.title === t.title);
	if (!found) return el.classList.add('gone');
	chrome.tabs.update(found.id, {active: true});
	var self = tabsInWindow.find(tiw => tiw.active);
	if (self && self.id !== found.id) sendMessage({close: true, tabId: self.id});
}

function closeThisPage() {
	if (chrome.tabs && chrome.tabs.getCurrent) chrome.tabs.getCurrent(t => t ? chrome.tabs.remove(t.id) : window.close());
	else window.close();
}

window.onload = init
