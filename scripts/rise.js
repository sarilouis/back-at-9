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

// "2 days 16 hours", "45 minutes": the two largest units
function formatDuration(ms) {
	var units = [['day', 864e5], ['hour', 36e5], ['minute', 6e4]], parts = [];
	for (var [name, size] of units) {
		var n = Math.floor(ms / size);
		if (n > 0 || parts.length) {
			if (n > 0) parts.push(`${n} ${name}${n === 1 ? '' : 's'}`);
			ms -= n * size;
		}
		if (parts.length === 2 || (parts.length && n === 0)) break;
	}
	return parts.length ? parts.join(' ') : 'less than a minute';
}
var shortDuration = text => text.replace(/ days?/, ' d').replace(/ hours?/, ' h').replace(/ minutes?/, ' min');
var capitalizeFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
// "Fri 11 Dec", or "today" and its neighbours, for the headline sentence
var dayForSentence = time => ['today', 'yesterday', 'tomorrow'].includes(formatDay(time)) ? formatDay(time) : dayjs(time).format(dayjs(time).year() === dayjs().year() ? 'ddd D MMM' : 'ddd D MMM YYYY');
var clockHtml = time => {
	var t = formatClock(time);
	return HOUR_FORMAT === 24 ? t : t.replace(/ (am|pm)$/, '<i>$1</i>');
};

function populate(found) {
	if (!found || !found.tabs) return setTimeout(_ => window.close(), 1000);
	var startUp = found.startUp || (found.repeat && found.repeat.type === 'startup');
	// a repeating window already has its next time, and isn't marked opened: it came back now
	var backAt = found.opened || (found.repeat ? dayjs().valueOf() : found.wakeUpTime);
	var due = found.wakeUpTime;
	var early = !found.repeat && !startUp && found.opened && found.opened < due - 60e3;
	var late = !found.repeat && !startUp && !early && backAt > due + 10 * 60e3;

	document.getElementById('headline').innerText = early ? 'Back early.' : late ? 'Back.' : 'Back on time.';
	var snoozed = `${dayForSentence(found.timeCreated)} at ${formatClock(found.timeCreated)}`;
	var back = startUp ? `when ${getBrowserName()} started` : `${dayForSentence(backAt)} at ${formatClock(backAt)}`;
	var when = document.getElementById('when');
	when.replaceChildren(
		'Snoozed ', Object.assign(document.createElement('b'), {innerText: snoozed}),
		', back ', Object.assign(document.createElement('b'), {innerText: back}),
		`, ${formatDuration(Math.max(0, backAt - found.timeCreated))} later${late ? `. It was due ${dayForSentence(due)} at ${formatClock(due)}, while ${getBrowserName()} was closed or asleep` : ''}.`);
	when.title = found.title || '';

	document.getElementById('from-day').innerText = `Snoozed ${dayForSentence(found.timeCreated)}`;
	document.getElementById('from-time').innerHTML = clockHtml(found.timeCreated);
	document.getElementById('to-day').innerText = capitalizeFirst(`back ${dayForSentence(backAt)}`);
	document.getElementById('to-time').innerHTML = clockHtml(backAt);
	document.getElementById('took').innerText = shortDuration(formatDuration(Math.max(0, backAt - found.timeCreated)));

	var n = found.tabs.length;
	document.getElementById('count').innerText = `${n} tab${n === 1 ? ' is' : 's are'} back`;

	var tabList = document.querySelector('.tab-list');
	tabList.replaceChildren(...found.tabs.map(t => {
		var tab = Object.assign(document.createElement('button'), {type: 'button', className: 'tab tab-shape'});
		tab.setAttribute('role', 'listitem');
		tab.setAttribute('data-url', t.url);
		tab.setAttribute('aria-label', `Go to ${t.title || t.url}`);
		var icon = Object.assign(document.createElement('img'), {className: 'fav', src: getFaviconUrl(t.url), alt: ''});
		var text = wrapInDiv('txt',
			Object.assign(document.createElement('span'), {className: 'tab-title', innerText: t.title || getBetterUrl(t.url)}),
			Object.assign(document.createElement('span'), {className: 'site', innerText: getSite(t.url) || getBetterUrl(t.url)}));
		var go = Object.assign(document.createElement('i'), {className: 'ic go'});
		go.style.setProperty('--i', 'url(../icons/open.svg)');
		go.setAttribute('aria-hidden', 'true');
		tab.append(icon, text, go);
		tab.addEventListener('click', _ => goToTab(tab, t));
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
