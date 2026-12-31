// The browser's name for people to read. getBrowser() treats every Chromium browser as 'chrome'.
function getBrowserName() {
	if (navigator.userAgent.includes('Edg/')) return 'Edge';
	return {firefox: 'Firefox', safari: 'Safari', chrome: 'Chrome'}[getBrowser()];
}
function getBrowser() {
	if (!!navigator.userAgent.match(/safari/i) && !navigator.userAgent.match(/chrome/i) && typeof document !== 'undefined' && typeof document.body.style.webkitFilter !== 'undefined') return 'safari';
	//if (!!window.sidebar) return 'firefox';
	if (!!navigator.userAgent.match(/firefox/i)) return 'firefox';
	return 'chrome';
}

/*	LANGUAGE	*/
// The words are in _locales/<language>/messages.json (the browser picks the language; English is the default).
// t(key, ...values) fills a message's placeholders in order; tn(key, n, ...values) picks key_one, key_few,
// key_other… for n by the language's plural rules, with n as the first value. Keys that are missing show as the key,
// so they're easy to spot. Date and time patterns (Day.js format strings) are messages too, so a language can reorder them.
var LOCALE = (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || 'en';
function t(key, ...values) {
	var m = chrome.i18n.getMessage(key, values.flat().map(String));
	if (!m) console.warn('Back at 9: no message for', key);
	return m || key;
}
var PLURAL_RULES = new Intl.PluralRules(LOCALE);
function tn(key, n, ...values) {
	var subs = [n.toLocaleString(LOCALE), ...values.flat()].map(String);
	return chrome.i18n.getMessage(`${key}_${PLURAL_RULES.select(n)}`, subs) || t(`${key}_other`, ...subs);
}
// A message with page elements in its placeholders (a link in a sentence), as a fragment: no HTML in translations
function tNodes(key, ...nodes) {
	var marks = nodes.map((_, i) => `\uE000${i}\uE001`);
	var frag = document.createDocumentFragment();
	t(key, ...marks).split(/(\uE000\d+\uE001)/).forEach(part => {
		var m = part.match(/^\uE000(\d+)\uE001$/);
		frag.append(m ? nodes[m[1]] : part);
	});
	return frag;
}
// A page's title inside a sentence keeps its own direction (an English title in Arabic, a Hebrew one in English)
var isolate = s => `\u2068${s}\u2069`;
// Text to put inside an HTML template: translations are text, never markup
var escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
// The words written into a page's HTML: data-i18n="…" sets the text; data-i18n-title, -placeholder, -aria-label and
// -alt set those attributes; data-i18n-text="…" sets only the element's own words and keeps its children (a hint,
// an icon); data-i18n-nodes="…" fills the message around the element's own children, in order.
function localizePage(root = document) {
	root.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
	root.querySelectorAll('[data-i18n-text]').forEach(el => {
		var text = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
		if (text) text.data = text.data.replace(/\S(.*\S)?/s, t(el.dataset.i18nText).replace(/\$/g, '$$$$'));
	});
	['title', 'placeholder', 'aria-label', 'alt'].forEach(attr => root.querySelectorAll(`[data-i18n-${attr}]`).forEach(el => el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`)))));
	root.querySelectorAll('[data-i18n-nodes]').forEach(el => el.replaceChildren(tNodes(el.dataset.i18nNodes, ...el.children)));
	if (root === document) {
		document.documentElement.lang = LOCALE;
		document.documentElement.dir = t('@@bidi_dir');
	}
}
// Day.js speaks English only; in other languages its day and month names come from the browser
function setDateLanguage() {
	if (typeof dayjs === 'undefined' || /^en\b/i.test(LOCALE)) return;
	var names = (opts, n, make) => [...Array(n).keys()].map(i => new Intl.DateTimeFormat(LOCALE, opts).format(make(i)));
	var day = i => new Date(Date.UTC(2023, 0, 1 + i, 12)), month = i => new Date(Date.UTC(2023, i, 15, 12));
	dayjs.locale({
		name: LOCALE.toLowerCase(),
		weekdays: names({weekday: 'long', timeZone: 'UTC'}, 7, day),
		weekdaysShort: names({weekday: 'short', timeZone: 'UTC'}, 7, day),
		weekdaysMin: names({weekday: 'narrow', timeZone: 'UTC'}, 7, day),
		months: names({month: 'long', timeZone: 'UTC'}, 12, month),
		monthsShort: names({month: 'short', timeZone: 'UTC'}, 12, month),
		ordinal: n => t('ordinal', n),
		meridiem: (h, m, lower) => {
			var s = new Intl.DateTimeFormat(LOCALE, {hour: 'numeric', hour12: true, timeZone: 'UTC'}).formatToParts(new Date(Date.UTC(2023, 0, 1, h))).find(p => p.type === 'dayPeriod');
			s = s ? s.value : h < 12 ? 'AM' : 'PM';
			return lower ? s.toLowerCase() : s;
		},
	});
}
setDateLanguage();
// the pages load their scripts at the end of <body>, so their HTML is all there by now
if (typeof document !== 'undefined' && document.body) localizePage();
// Whether the words shown are the English ones (also when the browser's language has no translation yet): English
// option names are in Title Case and become sentence case when shown (sayLabel), and English ordinals are "1st", "2nd"…
var ENGLISH_WORDS = /^en\b/i.test(t('core_language'));

/*	ASYNCHRONOUS FUNCTIONS	*/
/*	GET 	*/
async function getSnoozedTabs(ids) {
	var p = await new Promise(r => chrome.storage.local.get('snoozed', r));
	if (!p.snoozed) return [];
	if (!ids || (ids.length && ids.length === 0)) return p.snoozed;
	var found = p.snoozed.filter(s => s.id && (ids.length ? ids.includes(s.id) : ids === s.id));
	return found.length === 1 ? found[0] : found;
}
async function getOptions(keys) {
	var p = await new Promise(r => chrome.storage.local.get('snoozedOptions', r));
	if (!p.snoozedOptions) return [];
	if (!keys) return p.snoozedOptions;
	if (typeof keys === 'string') return p.snoozedOptions[keys];
	return Object.keys(p.snoozedOptions).filter(k => keys.includes(k)).reduce((o, k) => {o[k] = p.snoozedOptions[k];return o},{});
	
}
async function getTabsInWindow(active) {
	if (getBrowser() === 'safari') active = true;
	var p = new Promise(r => chrome.tabs.query({active: active, currentWindow: true}, r));
	if (!active) return p;
	var tabs = await p;
	return tabs[0];
}
async function getAllWindows() {
	return new Promise(r => chrome.windows.getAll({windowTypes: ['normal']}, r));
}
async function getTabId(url) {
	var tabsInWindow = await getTabsInWindow();
	if (!tabsInWindow.length) tabsInWindow = [tabsInWindow];
	var foundTab  = tabsInWindow.find(t => t.url === url);
	return foundTab ? parseInt(foundTab.id) : false; 
}
async function findTabAnywhere(url, tabDBId) {
	var wins = await getAllWindows(), found = false;
	if (!wins || !wins.length) return found;
	for (var wid of wins.map(w => w.id)) {
		if (found) return;
		var tabs = await new Promise(r => chrome.tabs.query({windowId: wid}, r));
		if (url && tabs && tabs.some(t => t.url === url)) return found = tabs.find(t => t.url === url);
		if (!url && tabDBId && tabs && tabs.some(t => t.url.indexOf(tabDBId) > -1)) return found = tabs.find(t => t.url.indexOf(tabDBId) > -1);
	}
	return found;
}
async function getKeyBindings() {
	if (!chrome.commands) return [];
	return new Promise(r => chrome.commands.getAll(r));
}
async function getStorageSize() {
	if (getBrowser() !== 'firefox') return new Promise(r => chrome.storage.local.getBytesInUse(r));
	var tabs = await getSnoozedTabs();
	var options = await getOptions();
	return calcObjectSize(tabs) + calcObjectSize(options);
}

/*	SAVE 	*/
async function saveOption(key, val) {
	if (!key || !val) return;
	var o = await getOptions();
	o[key] = val;
	await saveOptions(o);
}
async function saveOptions(o) {
	if (!o) return;
	return new Promise(r => chrome.storage.local.set({'snoozedOptions': o}, r));
}
async function saveTab(t) {
	if (!t || !t.id) return;
	var tabs = await getSnoozedTabs();
	if (tabs.some(tab => tab.id === t.id)) {
		tabs[tabs.findIndex(tab => tab.id === t.id)] = t;
	} else {
		tabs.push(t);
	}
	await saveTabs(tabs);
}
async function saveTabs(tabs) {
	if (!tabs) return;
	return new Promise(r => chrome.storage.local.set({'snoozed': tabs}, r));
}
// Manifest V3 rejects a message nobody is listening for (for example, when no Back at 9 page is open). That's expected, so ignore it.
async function sendMessage(msg) {
	try { return await chrome.runtime.sendMessage(msg) } catch (e) {}
}
/*	CREATE 	*/
async function createAlarm(when, willWakeUpATab) {
	bgLog(['Next Alarm at', dayjs(when).format('HH:mm:ss DD/MM/YY')], ['', willWakeUpATab ? 'yellow':'white'])
	await chrome.alarms.create('wakeUpTabs', {when});
}
async function createNotification(id, title, imgUrl, message, force) {
	var n = await getOptions('notifications');
	if (n === 'sound') await playSound('sounds/chime.mp3');
	if (!chrome.notifications || (n && n === 'off' && !force)) return;
	var options = {type: 'basic', iconUrl: chrome.runtime.getURL(imgUrl), title, message};
	await (id ? chrome.notifications.create(String(id), options) : chrome.notifications.create(options));
}
// The toolbar icon: a lighter one on dark toolbars. Firefox swaps it in itself (theme_icons, added by build.py), so it's
// left alone there: setting it would override that. Chrome and Edge have one icon for every theme, so it's set from
// the browser's light or dark mode: by every page while it's open, and by the background when the browser starts.
var toolbarIcons = dark => ({16: `/icons/ext-icon-16${dark ? '-dark' : ''}.png`, 32: `/icons/ext-icon-32${dark ? '-dark' : ''}.png`});
async function setToolbarIcon(dark) {
	var action = chrome.action || chrome.browserAction;
	if (getBrowser() === 'firefox' || !action || !action.setIcon) return;
	try { await action.setIcon({path: toolbarIcons(dark)}) } catch (e) {}
}
// From the background (a service worker can't read the colour scheme): ask an offscreen document, which closes itself
async function checkToolbarTheme() {
	if (!chrome.offscreen || getBrowser() === 'firefox') return;
	// a few tries: the document may be closing just as the question is sent (after playing the chime)
	for (var i = 0; i < 3; i++) {
		try {
			var existing = await chrome.runtime.getContexts({contextTypes: ['OFFSCREEN_DOCUMENT']});
			if (!existing.length) await chrome.offscreen.createDocument({url: 'html/offscreen.html', reasons: ['MATCH_MEDIA'], justification: 'Pick the toolbar icon for a light or dark browser theme'});
			var dark = await sendMessage({colorScheme: true});
			if (typeof dark === 'boolean') return await setToolbarIcon(dark);
		} catch (e) {}
		await new Promise(r => setTimeout(r, 300));
	}
}
// A Manifest V3 service worker (Chrome, Edge) can't play audio, so it plays the sound in an offscreen document instead
async function playSound(path) {
	try {
		if (typeof Audio !== 'undefined') return await new Audio(chrome.runtime.getURL(path)).play();
		if (!chrome.offscreen) return;
		var existing = await chrome.runtime.getContexts({contextTypes: ['OFFSCREEN_DOCUMENT']});
		if (!existing.length) await chrome.offscreen.createDocument({url: 'html/offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Play the notification sound when a tab wakes up'});
		await sendMessage({playSound: path});
	} catch (e) {}
}
async function createWindow(tabId) {
	return new Promise(r => chrome.windows.create({url: `/html/rise-and-shine.html#${tabId}`}, r));
}
var isIncognitoAllowed = _ => new Promise(r => chrome.extension.isAllowedIncognitoAccess(r));
// The windows you've used, last used first, noted by the background as the focus moves. Ids only, in memory: they
// mean nothing once the browser closes. Changes run one at a time, so quick switches don't overwrite each other.
var usedWindowsQueue = Promise.resolve();
function rememberUsedWindow(id) {
	if (!chrome.storage.session || !(id >= 0)) return usedWindowsQueue;	// -1: the focus left the browser
	return usedWindowsQueue = usedWindowsQueue.then(async _ => {
		await chrome.storage.session.set({usedWindows: [id, ...(await getUsedWindows()).filter(w => w !== id)].slice(0, 50)});
	}).catch(_ => {});
}
async function getUsedWindows() {
	try { return (await chrome.storage.session.get('usedWindows')).usedWindows || [] } catch (e) { return [] }
}
// The window to open tabs in, of the right kind (private or not): the focused one, otherwise the one used last.
// No window is focused while you're in another app, and getAll() lists windows in the order they were opened, so its
// last one can be a window you haven't touched in days: it's only used when nothing else is known.
// From the background, the "current window" can be a private window, so this is picked explicitly.
async function getTargetWindow(incognito = false) {
	var windows = (await getAllWindows()).filter(w => !!w.incognito === !!incognito);
	var focused = windows.find(w => w.focused);
	if (focused || windows.length < 2) return focused || windows[0];
	// the browser's own answer can be a popup or a window of the other kind: then go by the ones noted
	var last = await getLastFocusedWindow();
	for (var id of [last && last.id, ...await getUsedWindows()]) {
		var used = windows.find(w => w.id === id);
		if (used) return used;
	}
	return windows[windows.length - 1];
}
async function getLastFocusedWindow() {
	// fails when that's a private window Back at 9 isn't allowed in
	try { return await chrome.windows.getLastFocused({windowTypes: ['normal']}) } catch (e) { return undefined }
}
// Firefox reader view pages are saved as about:reader; open the original page instead
var getOpenableUrl = url => url.startsWith('about:reader') ? decodeURIComponent(url.substr(url.lastIndexOf('url=') + 4)) : url;
// A new window holding just these tabs (a window created empty would also get a blank new tab)
async function createWindowWithTabs(tabs, incognito = false) {
	var w = await chrome.windows.create({url: tabs.map(t => getOpenableUrl(t.url)), incognito});
	var created = w.tabs && w.tabs.length ? w.tabs : await chrome.tabs.query({windowId: w.id});
	for (var i = 0; i < tabs.length; i++) if (tabs[i].pinned && created[i]) await chrome.tabs.update(created[i].id, {pinned: true});
	return w;
}

/*	CONFIGURE	*/

// "Week starts on" (Settings): Day.js weeks (startOf('week'), isSame(…, 'week')) follow it, so "This week", "Next week",
// the Snoozed tabs groups and the rail's segments all start on that day. Pages await WEEK_START_READY before drawing.
function applyWeekStart(n) {
	n = parseInt(n);
	dayjs.Ls[dayjs.locale()].weekStart = n >= 0 && n <= 6 ? n : 0;
}
var WEEK_START_READY = getOptions('weekStart').then(n => applyWeekStart(n ?? localWeekStart()), _ => applyWeekStart(localWeekStart()));
chrome.storage.onChanged.addListener(changes => {
	if (changes.snoozedOptions && changes.snoozedOptions.newValue) applyWeekStart(changes.snoozedOptions.newValue.weekStart);
});
// The next given weekday (0 = Sunday) after today: a week away when today is that day. Doesn't depend on the week start.
var nextWeekday = (now, day) => now.startOf('d').add((day - now.day() + 7) % 7 || 7, 'd');

async function setTheme() {
	var t = await getOptions('theme');
	if (t === 'system') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	document.body.classList.toggle('dark', t === 'dark');
	try { localStorage.setItem('lastTheme', t) } catch (e) {}
}
if (typeof document !== 'undefined') {
	// the theme last used, at once: reading the setting takes a moment, and a dark page shouldn't show a light frame first
	try { if (document.body && localStorage.getItem('lastTheme') === 'dark') document.body.classList.add('dark') } catch (e) {}
	setTheme();
	// keep the toolbar icon in step with the browser's light or dark mode while a page is open
	if (window.matchMedia) {
		var darkScheme = window.matchMedia('(prefers-color-scheme: dark)');
		setToolbarIcon(darkScheme.matches);
		darkScheme.addEventListener('change', e => setToolbarIcon(e.matches));
	}
}

// the page's first drawing is done: show its content (body.drawing in common.css)
function showDrawnPage() {
	document.body.classList.replace('drawing', 'drawn');
}

var HOUR_FORMAT = 12;
async function fetchHourFormat() {
	var t = await getOptions('hourFormat');
	HOUR_FORMAT = t && [24, 12].includes(t) ? t : localHourFormat();
}

async function updateBadge(cachedTabs, cachedBadge) {
	var num = 0;
	var badge = cachedBadge || await getOptions('badge');
	var tabs = cachedTabs || await getSnoozedTabs();
	tabs = sleeping(tabs);
	if (tabs.length > 0 && badge && ['all','today'].includes(badge)) num = badge === 'today' ? today(tabs).length : tabs.length;
	var action = chrome.action || chrome.browserAction;
	action.setBadgeText({text: num > 0 ? num.toString() : ''});
	action.setBadgeBackgroundColor({color: '#FF5B2E'});
	if (action.setBadgeTextColor) action.setBadgeTextColor({color: '#FFFFFF'});
}

/*	OPEN 	*/

// open tab for an extension page
async function openExtensionTab(url) {
	if (getBrowser() === 'safari') url = chrome.runtime.getURL(url);
	// Back at 9's pages open in a normal window, even when called from the background while a private window is in front
	var target = getBrowser() === 'safari' ? null : await getTargetWindow(false);
	if (getBrowser() !== 'safari' && !target) return chrome.windows.create({url});
	var tabs = target ? await chrome.tabs.query({windowId: target.id}) : await getTabsInWindow();
	if (getBrowser() === 'safari' && !tabs.length) tabs = [tabs];
	if (target && !target.focused) chrome.windows.update(target.id, {focused: true});
	var extTabs = tabs.filter(t => isDefault(t));
	if (extTabs.length === 1){chrome.tabs.update(extTabs[0].id, {url, active: true})}
	else if (extTabs.length > 1) {
		var activeTab = extTabs.some(et => et.active) ? extTabs.find(et => et.active) : extTabs.reduce((t1, t2) => t1.index > t2.index ? t1 : t2);
		chrome.tabs.update(activeTab.id, {url, active: true});
		chrome.tabs.remove(extTabs.filter(et => et !== activeTab).map(t => t.id))		
	} else {
		var activeTab = tabs.find(t => t.active);
		if (activeTab && ['New Tab', 'Start Page'].includes(activeTab.title)) {chrome.tabs.update(activeTab.id, {url})}
		else {chrome.tabs.create(target ? {url, windowId: target.id} : {url})}
	}
}

/*	SAYING WHEN (notifications, the back on time page): the tab first, then the exact time 	*/
// "9:00 am", or "21:00" with the 24-hour setting
var formatClock = time => dayjs(time).format(HOUR_FORMAT === 24 ? t('core_fmt_clock_24') : t('core_fmt_clock_12'));
// "Fri 11 Dec", with the year if it isn't this one
var formatDate = time => dayjs(time).format(dayjs(time).year() === dayjs().year() ? t('core_fmt_day_date') : t('core_fmt_day_date_year'));
// "today", "yesterday", "tomorrow", "Fri" within a week either way, otherwise "Fri 11 Dec" (with the year if it isn't this one)
function formatDay(time) {
	var d = dayjs(time), days = d.startOf('d').diff(dayjs().startOf('d'), 'd');
	if (days === 0) return t('core_day_today');
	if (days === -1) return t('core_day_yesterday');
	if (days === 1) return t('core_day_tomorrow');
	if (Math.abs(days) < 7) return d.format('ddd');
	return formatDate(time);
}
// "Fri @ 4:12 pm", "today @ 9:00 am": times are written with an @, like the name
var formatWhen = time => t('core_when', formatDay(time), formatClock(time));
// a window's or selection's name, as it's saved: "5 tabs from 3 different websites", "5 selected tabs from 1 website"
var getWindowTitle = (tabs, selection) => t('core_window_title', selection ? tn('core_selected_tab_count', tabs.length) : getTabCountLabel(tabs), getSiteCountLabel(tabs));
// a window's or selection's name for a notification: "5 tabs from 3 sites", or "5 tabs · Lisbon trip" once it's been renamed.
// Names saved before Back at 9 was translated are in English; later ones are in the language of the time.
function getGroupLabel(entry) {
	var title = entry.title || '';
	if (/^\d+ (selected )?tabs? from /.test(title)) return title.replace(' selected tab', ' tab');
	if (title && entry.tabs && [getWindowTitle(entry.tabs), getWindowTitle(entry.tabs, true)].includes(title)) return getWindowTitle(entry.tabs);
	return t('core_group_renamed', getTabCountLabel(entry.tabs), isolate(title));
}
async function notifyBack(entry, title) {
	await fetchHourFormat();	// the background never loads the 12/24-hour setting otherwise
	var site = !entry.tabs && entry.url && getSite(entry.url);
	createNotification(entry.id, title, 'icons/ext-icon-128.png', site ? t('core_notify_snoozed_on', formatWhen(entry.timeCreated), site) : t('core_notify_snoozed', formatWhen(entry.timeCreated)));
}

/*	WHERE TABS COME BACK (Settings › Coming back)	*/
// Window ids only mean something until the browser closes: after a restart, the same id can belong to another window.
// So a snooze also records which browser session it came from, and its window only counts in that same session.
async function getBrowserSession() {
	if (!chrome.storage.session) return null;
	try {
		var s = await chrome.storage.session.get('browserSession');
		if (s.browserSession) return s.browserSession;
		var id = getRandomId();
		await chrome.storage.session.set({browserSession: id});
		return id;
	} catch (e) { return null }
}
// What a snoozed tab or selection remembers about the window it came from
async function getSourceWindow(windowId) {
	var browserSession = windowId !== undefined && windowId >= 0 && await getBrowserSession();
	return browserSession ? {windowId, browserSession} : {};
}
// The window an entry comes back in, or undefined for a new window. A private entry only ever goes to a private window.
// Coming back by itself follows the setting: 'same', the window it was snoozed from if that's still open, otherwise
// the window you're using; 'current', the window you're using; 'new', a new window, which everything coming back
// at the same moment shares (batch). Opened by hand (Snoozed tabs), it goes to the window you're using.
async function getReturnWindow(t, automatic = false, batch = null) {
	var incognito = !!t.incognito && await isIncognitoAllowed();
	var where = automatic ? (await getOptions('comeBack') || DEFAULT_OPTIONS.comeBack) : 'current';
	if (where === 'new') return batch ? batch[incognito ? 'private' : 'normal'] : undefined;
	if (where === 'same' && t.windowId !== undefined && t.browserSession && t.browserSession === await getBrowserSession()) {
		try {
			var w = await chrome.windows.get(t.windowId);
			if (w && w.type === 'normal' && !!w.incognito === incognito) return w.id;
		} catch (e) {}	// closed since
	}
	var target = await getTargetWindow(incognito);
	return target ? target.id : undefined;
}
var rememberNewWindow = (batch, w) => { if (batch && w) batch[w.incognito ? 'private' : 'normal'] = w.id };

// Opens in windowId if given; otherwise where getReturnWindow() says, in a new window if that's none.
// A tab snoozed from a private window opens in a private window (while Back at 9 is still allowed in them).
async function openTab(tab, windowId, automatic = false, batch = null) {
	tab.url = getOpenableUrl(tab.url);
	if (!windowId) {
		windowId = await getReturnWindow(tab, automatic, batch);
		if (!windowId) rememberNewWindow(batch, await createWindowWithTabs([tab], !!tab.incognito && await isIncognitoAllowed()));
	}
	if (windowId) await chrome.tabs.create({url: tab.url, active: false, pinned: tab.pinned, windowId});
	if (!automatic) return;
	await notifyBack(tab, t('core_notify_back', isolate(tab.title || getBetterUrl(tab.url))));
}

async function openSelection(sel, automatic = false, batch = null) {
	// selected tabs from a private window go back to a private window
	var targetId = !sel.newWindow && await getReturnWindow(sel, automatic, batch);
	if (targetId) for (var s of sel.tabs) await openTab(s, targetId);
	else rememberNewWindow(batch, await createWindowWithTabs(sel.tabs, !!sel.incognito && await isIncognitoAllowed()));
	if (!automatic) return;
	await notifyBack(sel, t('core_notify_back', getGroupLabel(sel)));
}

async function openWindow(win, automatic = false) {
	// A window snoozed from a private window comes back as a private window. It skips the back on time page:
	// Chrome and Edge don't open extension pages in private windows.
	if (win.incognito && await isIncognitoAllowed()) {
		var privateWindow = await createWindowWithTabs(win.tabs, true);
		chrome.windows.update(privateWindow.id, {focused: true});
		if (automatic) await notifyBack(win, t('core_notify_window_back', getGroupLabel(win)));
		return;
	}
	var targetWindowID, normalWindow = await getTargetWindow(false);
	var currentWindow = normalWindow ? await chrome.tabs.query({windowId: normalWindow.id}) : [];
	if (currentWindow.length && (currentWindow.filter(isDefault).length === currentWindow.length || (typeof win.newWindow === 'boolean' && win.newWindow === false))) {
		await openExtensionTab(`/html/rise-and-shine.html#${win.id}`);
		targetWindowID = currentWindow[0].windowId;
	} else {
		var window = await createWindow(win.id);
		targetWindowID = window.id;
	}

	// send message to map browser tabs to tab-list in rise-and-shine.html (the back on time page)
	var loadingCount = 0;
	chrome.tabs.onUpdated.addListener(async function cleanTabsAfterLoad(id, state, title) {
		if (loadingCount > win.tabs.length) {
			sendMessage({startMapping: true});
			chrome.tabs.onUpdated.removeListener(cleanTabsAfterLoad)
		}
		if (state.status === 'loading' && state.url) loadingCount ++;
	});

	for (var s of win.tabs) await openTab(s, targetWindowID);
	chrome.windows.update(targetWindowID, {focused: true});
	
	if (!automatic) return;
	await notifyBack(win, t('core_notify_window_back', getGroupLabel(win)));
	return;
}

async function editSnoozed(tabId, snoozeTime, duplicating) {
	var t = await getSnoozedTabs(tabId);
	['startUp', 'opened', 'deleted', 'repeat', 'paused'].forEach(prop => delete t[prop]);
	t.wakeUpTime = snoozeTime === 'startup' ? dayjs().add(20, 'y').valueOf() : dayjs(snoozeTime).valueOf(),
	t.timeCreated = dayjs().valueOf();
	t.id = duplicating ? getRandomId() : t.id;
	if (snoozeTime === 'startup') t.startUp = true;
	await saveTab(t);
	return duplicating ? {duped: true} : {edited: true}
}

async function editRecurringSnoozed(tabId, data, duplicating) {
	var t = await getSnoozedTabs(tabId);
	['startUp', 'opened', 'deleted', 'paused'].forEach(prop => delete t[prop]);
	t.wakeUpTime = await calculateNextSnoozeTime(data);
	t.timeCreated = dayjs().valueOf();
	if (data.type === 'startup') t.startUp = true;
	t.repeat = data;
	t.id = duplicating ? getRandomId() : t.id;
	await saveTab(t);
	return duplicating ? {duped: true} : {edited: true}
}

async function editSnoozeRecurring(tabId, data, ) {
	var t = await getSnoozedTabs(tabId);
	['startUp', 'opened', 'deleted', 'repeat', 'paused'].forEach(prop => delete t[prop]);
	if (data.type === 'startup') t.startUp = true;
	t.wakeUpTime = await calculateNextSnoozeTime(data);
	t.modifiedTime = dayjs().valueOf();
	t.repeat = data;
	t.paused = false;
	await saveTab(t);
	return {edited: true}
}

/*		SNOOZING 	*/
async function snoozeTab(snoozeTime, overrideTab) {
	var activeTab = overrideTab || await getTabsInWindow(true);
	if (!activeTab || !activeTab.url) return {};
	var sleepyTab = {
		id: getRandomId(),
		title: activeTab.title || getBetterUrl(activeTab.url),
		url: activeTab.url,
		...activeTab.pinned ? {pinned: true} : {},
		...activeTab.incognito ? {incognito: true} : {},
		...await getSourceWindow(activeTab.windowId),
		wakeUpTime: snoozeTime === 'startup' ? dayjs().add(20, 'y').valueOf() : dayjs(snoozeTime).valueOf(),
		timeCreated: dayjs().valueOf(),
	}
	if (snoozeTime === 'startup') sleepyTab.startUp = true;
	await saveTab(sleepyTab);
	sendMessage({logOptions: ['tab', sleepyTab, snoozeTime]});
	var tabId = activeTab.id || await getTabId(activeTab.url);
	return {tabId, tabDBId: sleepyTab.id}
}

async function snoozeWindow(snoozeTime, isASelection) {
	var tabsInWindow = await getTabsInWindow();
	var validTabs = tabsInWindow.filter(t => !isDefault(t) && isValid(t));
	if (isASelection) validTabs = validTabs.filter(t => t.highlighted);
	if (validTabs.length === 0) return {};
	if (validTabs.length === 1) {
		await snoozeTab(snoozeTime, validTabs[0])
		return closeAfterSnoozing(tabsInWindow, validTabs);
	}
	var sleepyGroup = {
		id: getRandomId(),
		wakeUpTime: snoozeTime === 'startup' ? dayjs().add(20, 'y').valueOf() : dayjs(snoozeTime).valueOf(),
		timeCreated: dayjs().valueOf(),
		title: getWindowTitle(validTabs, isASelection),
		...(validTabs.some(v => v.incognito)) ? {incognito: true} : {},
		// a selection comes back to this window (Settings › Coming back); a whole window comes back as a window
		...isASelection ? await getSourceWindow(validTabs[0].windowId) : {},
	}
	if (isASelection) sleepyGroup.selection = true;
	if (snoozeTime === 'startup') sleepyGroup.startUp = true;

	sleepyGroup = Object.assign(sleepyGroup, {
		tabs: validTabs.map(t => ({
			title: t.title,
			url: t.url,
			...t.pinned ? {pinned: true} : {}
		}))
	});
	await saveTab(sleepyGroup);
	sendMessage({logOptions: [isASelection ? 'selection' : 'window', sleepyGroup, snoozeTime]});	
	return closeAfterSnoozing(tabsInWindow, validTabs);
}
// Close only the tabs that were snoozed: tabs Back at 9 can't reopen (new tabs, some browser pages) stay open.
// The whole window closes only when every tab in it was snoozed.
var closeAfterSnoozing = (tabsInWindow, snoozedTabs) => snoozedTabs.length === tabsInWindow.length
	? {windowId: tabsInWindow[0].windowId}
	: {tabId: snoozedTabs.map(t => t.id)};

async function snoozeRecurring(target, data) {
	var sleepyObj = {
		id: getRandomId(),
		timeCreated: dayjs().valueOf(),
		repeat: data,
		paused: false,
	}

	var validTabs, activeTab, tabsInWindow = await getTabsInWindow();
	validTabs = tabsInWindow.filter(t => !isDefault(t) && isValid(t));
	if (target === 'tab') validTabs = validTabs.filter(t => t.active);
	if (target === 'selection') {
		validTabs = validTabs.filter(t => t.highlighted);
		sleepyObj.selection = true;
	}

	if (data.type === 'startup') sleepyObj.startUp = true;

	sleepyObj.wakeUpTime = await calculateNextSnoozeTime(data);
	// console.log(dayjs(sleepyObj.wakeUpTime).format('DD/MM/YY HH:mm'));

	if (validTabs.length === 0) return {};
	if (validTabs.length === 1 || target === 'tab') {
		var activeTab = validTabs && validTabs.length ? validTabs[0] : await getTabsInWindow(true);
		if (!activeTab || !activeTab.url) return {};
		Object.assign(sleepyObj, {
			title: activeTab.title || getBetterUrl(activeTab.url),
			url: activeTab.url,
			...activeTab.pinned ? {pinned: true} : {},
			...activeTab.incognito ? {incognito: true} : {},
			...await getSourceWindow(activeTab.windowId),
		});
	} else {
		Object.assign(sleepyObj, {
			title: getWindowTitle(validTabs, target === 'selection'),
			tabs: validTabs.map(t => ({
				title: t.title,
				url: t.url,
				...t.pinned ? {pinned: true} : {}
			})),
			...(validTabs.some(v => v.incognito)) ? {incognito: true} : {},
			...target === 'selection' ? await getSourceWindow(validTabs[0].windowId) : {},
		})
	}
	console.log(sleepyObj);
	await saveTab(sleepyObj);
	sendMessage({logOptions: [target, sleepyObj, sleepyObj.wakeUpTime]});
	if (target === 'tab') return {tabId: activeTab.id};
	if (target === 'window' || target === 'selection') return closeAfterSnoozing(tabsInWindow, validTabs);

}

async function getTimeWithModifier(choice) {
	var c = await getChoices([choice])
	var options = await getOptions(['morning', 'evening', 'popup']);
	var modifier = options.popup ? options.popup[choice] : '';
	options = upgradeSettings(options);
	var m = options[modifier] || [dayjs().hour(), dayjs().minute()];
	return dayjs(c.time).hour(m[0]).minute(m[1]);
}

async function getChoices(which) {
	var NOW = dayjs(), dayMonth = t('core_fmt_day_month');
	var config = await getOptions(['morning', 'evening', 'snoozeOptions']);
	if (typeof config.morning === 'number' || typeof config.evening === 'number') config = upgradeSettings(config);
	if (!config.morning) config.morning = DEFAULT_OPTIONS.morning;
	if (!config.evening) config.evening = DEFAULT_OPTIONS.evening;
	var all = {
		'startup': {
			label: t('core_choice_startup'),
			repeatLabel: t('core_repeat_startup'),
			startUp: true,
			time: NOW.add(20, 'y'),
			timeString: '',
			repeatTime: NOW.add(20, 'y'),
			repeatTimeString: '',
			repeat_id: 'startup',
		},
		'in-an-hour': {
			label: t('core_choice_in_an_hour'),
			repeatLabel: t('core_repeat_hourly'),
			time: NOW.add(1, 'h'),
			timeString: NOW.add(1, 'h').dayOfYear() == NOW.dayOfYear() ? t('core_today') : t('core_tomorrow'),
			repeatTime: NOW.add(1, 'h').format(getHourFormat(true)),
			repeatTimeString: t('core_starts_at'),
			repeat_id: 'hourly',
		},
		'today-morning': {
			label: t('core_choice_this_morning'),
			repeatLabel: '',
			time: NOW.startOf('d').hour(config.morning[0]).minute(config.morning[1]),
			timeString: t('core_today'),
			repeatTime: '',
			repeatTimeString: '',
			disabled: NOW.startOf('d').hour(config.morning[0]).minute(config.morning[1]).valueOf() < dayjs(),
			repeatDisabled: true,
		},
		'today-evening': {
			label: getEveningLabel(config.evening[0]),
			repeatLabel: t('core_repeat_daily'),
			time: NOW.startOf('d').hour(config.evening[0]).minute(config.evening[1]),
			timeString: t('core_today'),
			repeatTime: NOW.format(getHourFormat(true)),
			repeatTimeString: t('core_starts_tomorrow_at'),
			repeat_id: 'daily',
			disabled: NOW.startOf('d').hour(config.evening[0]).minute(config.evening[1]).valueOf() < dayjs(),
		},
		'tom-morning': {
			label: t('core_choice_tomorrow_morning'),
			repeatLabel: t('core_repeat_every_morning'),
			time: NOW.startOf('d').add(1,'d').hour(config.morning[0]).minute(config.morning[1]),
			timeString: NOW.add(1,'d').format(dayMonth),
			repeatTime: NOW.startOf('d').hour(config.morning[0]).minute(config.morning[1]).format(getHourFormat(true)),
			repeatTimeString: NOW < NOW.startOf('d').hour(config.morning[0]).minute(config.morning[1]) ? t('core_starts_today_at') : t('core_starts_tomorrow_at'),
			repeat_id: 'daily_morning',
		},
		'tom-evening': {
			label: getEveningLabel(config.evening[0], 'tomorrow'),
			repeatLabel: getEveningLabel(config.evening[0], 'every'),
			time: NOW.startOf('d').add(1,'d').hour(config.evening[0]).minute(config.evening[1]),
			timeString: NOW.add(1,'d').format(dayMonth),
			repeatTime: NOW.startOf('d').hour(config.evening[0]).minute(config.evening[1]).format(getHourFormat(true)),
			repeatTimeString: NOW < NOW.startOf('d').hour(config.evening[0]).minute(config.evening[1]) ? t('core_starts_today_at') : t('core_starts_tomorrow_at'),
			repeat_id: 'daily_evening',
		},
		'weekend': {
			label: t('core_choice_saturday'),
			repeatLabel: EVERY_WEEKDAY[6](),
			// the coming Saturday, whatever day the week starts on; on a Saturday, next Saturday rather than today
			time: nextWeekday(NOW, 6),
			timeString: nextWeekday(NOW, 6).format(dayMonth),
			repeatTime: NOW.startOf('d').format(getHourFormat(true)),
			repeatTimeString: WEEKDAYS_AT[6](),
			repeat_id: 'weekends',
		},
		'monday': {
			label: t('core_choice_next_monday'),
			repeatLabel: EVERY_WEEKDAY[1](),
			// tomorrow on a Sunday, otherwise the Monday after today (a week away on a Monday)
			time: nextWeekday(NOW, 1),
			timeString: nextWeekday(NOW, 1).format(dayMonth),
			repeatTime: NOW.startOf('d').format(getHourFormat(true)),
			repeatTimeString: WEEKDAYS_AT[1](),
			repeat_id: 'mondays',
		},
		'week': {
			label: t('core_choice_next_week'),
			repeatLabel: EVERY_WEEKDAY[NOW.day()](),
			time: NOW.startOf('d').add(1, 'week'),
			timeString: NOW.startOf('d').add(1, 'week').format(dayMonth),
			repeatTime: NOW.format(getHourFormat(true)),
			repeatTimeString: WEEKDAYS_AT[NOW.day()](),
			repeat_id: 'weekly',
			// disabled: NOW.day() === 1,
			// repeatDisabled: NOW.day() === 1 || NOW.day() === 6,
		},
		'month': {
			label: t('core_choice_next_month'),
			repeatLabel: t('core_repeat_monthly'),
			time: NOW.startOf('d').add(1, 'M'),
			timeString: NOW.startOf('d').add(1, 'M').format(dayMonth),
			repeatTime: NOW.format(getHourFormat(true)),
			repeatTimeString: t('core_repeat_day_of_month', getOrdinal(NOW.format('D'))),
			repeat_id: 'monthly',
		},
	}
	// the user's order, with hidden options and their own options (Settings > Snooze options)
	var ordered = {}, shown = 0;
	getSnoozeOptionList(config.snoozeOptions).forEach(o => {
		var c = o.custom ? buildCustomOptionChoice(o, NOW, config) : all[o.id];
		if (!c) return;
		c.hidden = !!o.hidden || shown >= MAX_SHOWN_CHOICES;
		c.custom = o.custom;
		c.name = c.label;
		if (!c.hidden) {
			// the number key that picks it in the popup: 0 to 9, top to bottom
			c.key = shown++;
			c.label = `${c.key}. ${c.label}`;
			if (c.repeatLabel) c.repeatLabel = `${c.key}. ${c.repeatLabel}`;
		}
		ordered[o.id] = c;
	});
	return which ? ordered[which] : ordered;
}

/*	SNOOZE OPTIONS 	*/
// The ten built-in options, in their original order. Settings can reorder and hide them, and add custom options:
// snoozeOptions = [{id, hidden}] for built-ins and [{id: 'custom-…', label, hidden, custom: {kind, …}}] for custom ones
const BUILT_IN_CHOICES = ['startup', 'in-an-hour', 'today-morning', 'today-evening', 'tom-morning', 'tom-evening', 'weekend', 'monday', 'week', 'month'];
const MAX_SHOWN_CHOICES = 10;
const DELAY_UNITS = ['minute', 'hour', 'day', 'week', 'month'];
function getSnoozeOptionList(saved) {
	var list = (Array.isArray(saved) ? saved : []).filter(o => o && o.id && (BUILT_IN_CHOICES.includes(o.id) || isValidCustomOption(o)));
	// built-in options missing from the list (or no list yet) go at the end, in their own order
	BUILT_IN_CHOICES.forEach(id => { if (!list.some(o => o.id === id)) list.push({id}) });
	return list;
}
function isValidCustomOption(o) {
	var c = o.custom;
	if (!c || !String(o.id).startsWith('custom-')) return false;
	if (c.kind === 'delay') return Number.isInteger(c.amount) && c.amount > 0 && c.amount < 1000 && DELAY_UNITS.includes(c.unit);
	if (c.kind === 'day') return Number.isInteger(c.weekday) && c.weekday >= 0 && c.weekday < 7 && (['morning', 'evening'].includes(c.time) || (Array.isArray(c.time) && c.time.length === 2));
	return false;
}
var getDateLabel = (time, now) => time.isSame(now, 'd') ? t('core_today') : time.isSame(now.add(1, 'd'), 'd') ? t('core_tomorrow') : time.format(t('core_fmt_day_month'));
// 'morning', 'afternoon', 'evening' or 'night' (a name for the code: CUSTOM_DAY_LABELS has the words)
var getPartOfDay = hour => hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
// "3 hours"
var DELAY_TEXTS = {minute: n => tn('core_delay_minutes', n), hour: n => tn('core_delay_hours', n), day: n => tn('core_delay_days', n), week: n => tn('core_delay_weeks', n), month: n => tn('core_delay_months', n)};
var getDelayText = c => DELAY_TEXTS[c.unit](c.amount);
// "In 3 hours"
var IN_DELAY_TEXTS = {minute: n => tn('core_in_minutes', n), hour: n => tn('core_in_hours', n), day: n => tn('core_in_days', n), week: n => tn('core_in_weeks', n), month: n => tn('core_in_months', n)};
// "Friday afternoon"
var CUSTOM_DAY_LABELS = {morning: d => t('core_custom_day_morning', d), afternoon: d => t('core_custom_day_afternoon', d), evening: d => t('core_custom_day_evening', d), night: d => t('core_custom_day_night', d)};
// "Every Monday" and "Mondays at", by weekday (0 = Sunday)
var EVERY_WEEKDAY = [_ => t('core_every_sunday'), _ => t('core_every_monday'), _ => t('core_every_tuesday'), _ => t('core_every_wednesday'), _ => t('core_every_thursday'), _ => t('core_every_friday'), _ => t('core_every_saturday')];
var WEEKDAYS_AT = [_ => t('core_sundays_at'), _ => t('core_mondays_at'), _ => t('core_tuesdays_at'), _ => t('core_wednesdays_at'), _ => t('core_thursdays_at'), _ => t('core_fridays_at'), _ => t('core_saturdays_at')];
function getDayTime(c, config) {
	return c.time === 'morning' ? config.morning : c.time === 'evening' ? config.evening : c.time;
}
// the label a custom option gets when it has none of its own: "In 3 hours", "Friday afternoon"
function getCustomOptionLabel(c, config) {
	if (c.kind === 'delay') return IN_DELAY_TEXTS[c.unit](c.amount);
	return CUSTOM_DAY_LABELS[getPartOfDay(getDayTime(c, config)[0])](dayjs().day(c.weekday).format('dddd'));
}
// (popup.js has its own buildCustomChoice, for "Choose your own time")
function buildCustomOptionChoice(o, NOW, config) {
	var c = o.custom, label = o.label || getCustomOptionLabel(c, config);
	if (c.kind === 'delay') {
		var time = NOW.add(c.amount, c.unit);
		return {
			label, repeatLabel: label, time, timeString: getDateLabel(time, NOW),
			repeatTime: '', repeatTimeString: '', repeatDisabled: true,
			icon: 'in-an-hour'
		};
	}
	// a day and time: the next time it comes round (today, if it's that day and the time is still ahead)
	var [hour, minute] = getDayTime(c, config);
	var time = NOW.startOf('d').day(c.weekday).hour(hour).minute(minute);
	while (time <= NOW) time = time.add(1, 'week');
	return {
		label, repeatLabel: t('core_repeat_custom', label), time, timeString: getDateLabel(time, NOW),
		repeatTime: time.format(getHourFormat(true)), repeatTimeString: WEEKDAYS_AT[time.day()](),
		repeat_id: 'weekly', weekday: c.weekday,
		icon: 'weekend'
	};
}

async function calculateNextSnoozeTime(data) {
	var NOW = dayjs(), TYPE = data.type, [HOUR, MINUTE] = data.time;
	if (TYPE === 'startup') {
		return NOW.add(20, 'y').valueOf();
	} else if (TYPE === 'hourly') {
		var isNextHour = NOW.minute() >= MINUTE ? 1 : 0;
		return NOW.startOf('h').add(isNextHour, 'h').minute(MINUTE).valueOf();
	} else if (TYPE === 'daily') {
		var isNextDay = NOW.hour() > HOUR || (NOW.hour() === HOUR && NOW.minute() >= MINUTE) ? 1 : 0;
		return NOW.startOf('d').add(isNextDay, 'd').hour(HOUR).minute(MINUTE).valueOf();
	} else if (TYPE === 'daily_morning') {
		var [m_hour, m_minute] = await getOptions('morning');
		var isNextDay = NOW.hour() > m_hour || (NOW.hour() === m_hour && NOW.minute() >= m_minute) ? 1 : 0;
		return NOW.startOf('d').add(isNextDay, 'd').hour(m_hour).minute(m_minute).valueOf();
	} else if (TYPE === 'daily_evening') {
		var [e_hour, e_minute] = await getOptions('evening');
		var isNextDay = NOW.hour() > e_hour || (NOW.hour() === e_hour && NOW.minute() >= e_minute) ? 1 : 0;
		return NOW.startOf('d').add(isNextDay, 'd').hour(e_hour).minute(e_minute).valueOf();
	} else if (['weekends', 'mondays', 'weekly', 'monthly', 'custom'].includes(TYPE)) {
		var days = [];
		if (data.weekly) {
			// weekdays are 0 (Sunday) to 6: this week's and next week's of each, counted from today, not from the week start
			var thisWeek = data.weekly.map(day => NOW.startOf('d').day(day).hour(HOUR).minute(MINUTE));
			days = thisWeek.concat(thisWeek.map(d => d.add(7, 'd')));
		} else if (data.monthly) {
			// a date the month doesn't have (the 29th to 31st) means that month's last day
			var inMonth = month => data.monthly.map(d => month.date(Math.min(d, month.daysInMonth())).hour(HOUR).minute(MINUTE));
			days = inMonth(dayjs().startOf('M')).concat(inMonth(dayjs().startOf('M').add(1, 'M')));
		}
		var ahead = days.filter(d => d > NOW).sort((a, b) => a - b);
		return ahead.length ? ahead[0].valueOf() : false;
	}
	return false;
}

/* END ASYNC FUNCTIONS */
var getFaviconUrl = url => {
	if (url.indexOf('file://') === 0) return '../icons/file.svg'
	// Chrome and Edge serve site icons from their own cache, so nothing leaves the device
	if (getBrowser() === 'chrome' && chrome.runtime.getManifest().permissions.includes('favicon')) return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=64`);
	// Firefox and Safari have no icon cache for extensions, so ask Google's favicon service for the site's icon
	return `https://www.google.com/s2/favicons?sz=64&domain_url=${getHostname(url)}`;
}

var getHostname = url => {
	try { return new URL(url).hostname || undefined } catch (e) { return undefined }
}

var getBetterUrl = url => {
	try { var u = new URL(url); return u.hostname + u.pathname } catch (e) { return url }
}

var getTabCountLabel = tabs => tn('core_tab_count', tabs.length);

var getSiteCountLabel = tabs => {
	var count = tabs.map(tab => getHostname(tab.url)).filter((v,i,s) => s.indexOf(v) === i).length;
	return tn('core_site_count', count);
}

var getTabType = t => {
	if (t.tabs && t.selection) return 'selection';
	if (t.tabs) return 'window';
	return 'tab';
}

var verifyTab = tab => {
	if (!tab) return false;
	if (!tab.title) return false;
	if (!tab.id) return false;
	if (!tab.url && (!tab.tabs || !tab.tabs.length)) return false;
	if (!tab.wakeUpTime) return false;
	if (!tab.timeCreated) return false;
	return true;
}

var sleeping = tabs => tabs.filter(t => !t.opened);

var today = tabs => tabs.filter(t => t.wakeUpTime && dayjs(t.wakeUpTime).dayOfYear() === dayjs().dayOfYear() && dayjs(t.wakeUpTime).year() === dayjs().year())

// Back at 9's own pages (by their address too: their titles are translated) and empty new tabs
var isDefault = tabs => (tabs.title && ['nap room | back at 9', 'snoozed tabs | back at 9', 'settings | back at 9', 'rise and shine | back at 9', 'back on time | back at 9','New Tab', 'Start Page'].includes(tabs.title)) || isOwnPage(tabs.url);
var isOwnPage = url => { try { return !!url && url.startsWith(chrome.runtime.getURL('html/')) && /\/html\/(nap-room|settings|rise-and-shine)\.html\b/.test(url) } catch (e) { return false } };

var isValid = tabs => {
	if (!tabs.url) return false;
	// Firefox reader view: openTab() converts these back to the original page's URL
	if (tabs.url.startsWith('about:reader')) return true;
	var validProtocols = ['http', 'https', 'ftp', 'chrome-extension', 'web-extension', 'moz-extension', 'extension', 'read'];
	// Chrome and Edge let extensions reopen local files and their own pages (settings, history...); Firefox allows neither
	if (getBrowser() == 'chrome') validProtocols.push('file', 'chrome', 'edge', 'brave', 'vivaldi', 'opera', 'view-source');
	// an empty new tab page has nothing to save
	if (/^(chrome|edge|brave|vivaldi|opera):\/\/(newtab|new-tab-page)\b/.test(tabs.url)) return false;
	return validProtocols.includes(tabs.url.substring(0, tabs.url.indexOf(':')));
}

var isSameYear = (a, b) => dayjs(a).year() === dayjs(b).year();

var capitalize = s => s.toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

var wrapInDiv = (attr, ...nodes) => {
	var div = Object.assign(document.createElement('div'), typeof attr === 'string' ? {className: attr} : attr);
	div.append(...nodes)
	return div;
}

var getRandomId = _ => [...Array(16)].map(_ => Math.random().toString(36)[2][Math.random() < .5 ? 'toLowerCase' : 'toUpperCase']()).join('');

var asc = (a, b) => a - b;
var desc = (a, b) => b - a;

var SIZES = {
	undefined: _ => 0,
	boolean: _ => 4,
	number: _ => 8,
	string: s => (new TextEncoder().encode(s)).length,
	object: o => !o ? 0 : Object.keys(o).reduce((total, key) => calcObjectSize(key) + calcObjectSize(o[key]) + total, 0)
}

// The clock and the first day of the week people expect in the browser's language, for a new install (Settings changes both)
function localHourFormat() {
	try { return /h2[34]/.test(new Intl.DateTimeFormat(LOCALE, {hour: 'numeric'}).resolvedOptions().hourCycle) ? 24 : 12 } catch (e) { return 12 }
}
function localWeekStart() {
	try { var l = new Intl.Locale(LOCALE), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; return w && w.firstDay ? w.firstDay % 7 : 0 } catch (e) { return 0 }
}

const DEFAULT_OPTIONS = {
	morning: [9, 0],
	evening: [18, 0],
	hourFormat: localHourFormat(),
	theme: 'light',
	notifications: 'on',
	history: 30,
	badge: 'today',
	closeDelay: 1000,
	comeBack: 'same',
	napCollapsed: [],
	weekStart: localWeekStart(),
	popup: {weekend: 'morning', monday: 'morning', week: 'morning', month: 'morning'},
	contextMenu: ['startup', 'in-an-hour', 'today-evening', 'tom-morning', 'weekend'],
	backup: 'off',
	// with sync on (Settings › Sync), where a due tab comes back: 'active', the device you're using; 'all', every device
	syncWake: 'active'
}

/*	EXPORT AND BACKUPS	*/
// Exports are an object marked with this format and a version. Older ones (Pillowtab, Snoozz) are {tabs, options}, and Snoozz's oldest are just the array of tabs.
const EXPORT_FORMAT = 'backat9-export';
const EXPORT_VERSION = 1;
// Settings that belong to this device rather than to the data, so an import never changes them
const DEVICE_SETTINGS = ['backup'];

async function buildExport({sleeping: withSleeping = true, history: withHistory = true, settings: withSettings = true} = {}) {
	var tabs = (await getSnoozedTabs()).filter(t => t.opened ? withHistory : withSleeping);
	var data = {format: EXPORT_FORMAT, version: EXPORT_VERSION, app: chrome.runtime.getManifest().version, exported: dayjs().valueOf(), tabs};
	if (withSettings) data.options = await getOptions();
	return data;
}

// A blob address where the page can make one; a Manifest V3 service worker can't, so it gets a data address
var fileUrl = (text, type) => typeof URL.createObjectURL === 'function'
	? URL.createObjectURL(new Blob([text], {type}))
	: `data:${type};charset=utf-8,` + encodeURIComponent(text);

var BACKUP_EVERY = {daily: 1, weekly: 7};
var BACKUPS_KEPT = 5;
var BACKUP_FOLDER = 'Back at 9 backups';

async function hasDownloadsPermission() {
	try { return await chrome.permissions.contains({permissions: ['downloads']}) } catch (e) { return false }
}
async function getBackupState() {
	var p = await new Promise(r => chrome.storage.local.get('backups', r));
	return Object.assign({last: 0, ids: []}, p.backups);
}
// Saves a full export to Downloads/Back at 9 backups and removes the oldest of its own backups beyond BACKUPS_KEPT.
// force: back up now even if the last backup is recent. Returns the time of the backup, or undefined if none was made.
async function runBackup(force = false) {
	var every = BACKUP_EVERY[await getOptions('backup')];
	if (!force && !every) return;
	if (!chrome.downloads || !await hasDownloadsPermission()) return;
	var state = await getBackupState();
	if (!force && state.last && dayjs().isBefore(dayjs(state.last).add(every, 'd'))) return;

	var data = await buildExport();
	var url = fileUrl(JSON.stringify(data), 'application/json');
	var now = dayjs();
	var id = await chrome.downloads.download({url, filename: `${BACKUP_FOLDER}/BackAt9_backup_${now.format('YYYY_MM_DD_HHmm')}.json`, conflictAction: 'uniquify', saveAs: false});
	if (url.startsWith('blob:')) setTimeout(_ => URL.revokeObjectURL(url), 60000);

	var ids = state.ids.concat(id);
	for (var old of ids.slice(0, Math.max(0, ids.length - BACKUPS_KEPT))) {
		// the file may have been moved or deleted already
		try { await chrome.downloads.removeFile(old) } catch (e) {}
		try { await chrome.downloads.erase({id: old}) } catch (e) {}
	}
	await new Promise(r => chrome.storage.local.set({backups: {last: now.valueOf(), ids: ids.slice(-BACKUPS_KEPT)}}, r));
	return now.valueOf();
}

var calcObjectSize = obj => SIZES[typeof obj](obj);

var clipboard = text => {
	var el = Object.assign(document.createElement('textarea'), {innerText: text});
	document.body.append(el); el.select();
	document.execCommand('copy'); el.remove();
}

// A Day.js format for the time on its own: "9:30 AM" ("9 AM" without showZeros), or "21:30"
var getHourFormat = showZeros => (HOUR_FORMAT && HOUR_FORMAT === 24) ? t('core_fmt_clock_24') : showZeros ? t('core_fmt_hour_minute_12') : t('core_fmt_hour_12');

// "This Evening", "Tomorrow Afternoon", "Every Night"…: the evening choices, named for the evening time (Settings)
var EVENING_LABELS = {
	'': {afternoon: _ => t('core_choice_this_afternoon'), evening: _ => t('core_choice_this_evening'), night: _ => t('core_choice_tonight')},
	tomorrow: {afternoon: _ => t('core_choice_tomorrow_afternoon'), evening: _ => t('core_choice_tomorrow_evening'), night: _ => t('core_choice_tomorrow_night')},
	every: {afternoon: _ => t('core_repeat_every_afternoon'), evening: _ => t('core_repeat_every_evening'), night: _ => t('core_repeat_every_night')},
};
var getEveningLabel = (hour, type) => {
	var part = 'evening';
	if (hour && hour <= 16) part = 'afternoon';
	if (hour && hour >= 20) part = 'night';
	return (EVENING_LABELS[type === 'tomorrow' || type === 'every' ? type : ''])[part]();
}
// "1st", "2nd"… in English; other languages say it their way (the ordinal message)
var getOrdinal = num => {
	num = parseInt(num);
	if (!ENGLISH_WORDS) return t('ordinal', num);
	if (num % 100 >= 11 && num % 100 <= 13) return `${num}th`;
	if (num % 10 === 1) return `${num}st`;
	if (num % 10 === 2) return `${num}nd`;
	if (num % 10 === 3) return `${num}rd`;
	return `${num}th`;
}

var resizeDropdowns = _ => {
	document.querySelectorAll('select').forEach(s => {
		s.addEventListener('change', e => {
			// a list that has no options yet (filled in when its dialog opens)
			if (e.target.selectedIndex < 0) return;
			var d = Object.assign(document.createElement('select'), {style: {visibility: 'hidden', position: 'fixed'}});
			var o = Object.assign(document.createElement('option'), {innerText: e.target.options[e.target.selectedIndex].text});
			d.append(o);
			e.target.after(d);
			e.target.style.width = `${d.getBoundingClientRect().width}px`;
			d.remove();
		});
		s.dispatchEvent(new Event('change'));
	});
}

var getUrlParam = p => {
	var url = new URLSearchParams(window.location.search);
	return url.get(p); 
}

var upgradeSettings = settings => {
	if (!settings) return;
	if (settings.morning && typeof settings.morning === 'number') settings.morning = [settings.morning, 0];
	if (settings.evening && typeof settings.evening === 'number') settings.evening = [settings.evening, 0];
	if (settings.popup && settings.timeOfDay) delete settings.timeOfDay;
	return settings;
}

var bgLog = (logs, colors, timestampColor = 'grey') => {
	var timestamp = dayjs().format('[%c]DD/MM/YY HH:mm:ss[%c] | ')
	logs = logs.map(l => '%c'+l+'%c').join(' ')
	colors.unshift(timestampColor);
	colors = colors.flatMap((v,i,a)=>i !== a.length ? [v, ''] : v).map(c => {
		var colors = {green:'limegreen', red:'crimson', blue:'dodgerblue', yellow:'gold', pink:'violet', grey:'slategrey', white: 'navajowhite'}
		return 'color:' + (colors[c] || 'unset')
	})
	console.log(timestamp + logs, ...colors)
}

var showIconOnScroll = _ => {
	var header = document.querySelector('body > div.flex.center')
	var logo = document.querySelector('body > div.scroll-logo');
	if (!header || !logo) return;

	logo.addEventListener('click', _ => window.scrollTo({top: 0,behavior: 'smooth'}));
	document.addEventListener('scroll', _ => {
		if (logo.classList.contains('hidden') && window.pageYOffset > (header.offsetHeight + header.offsetTop)) logo.classList.remove('hidden')
		if (!logo.classList.contains('hidden') && window.pageYOffset <= (header.offsetHeight + header.offsetTop)) logo.classList.add('hidden')
	})
}

/*	SEARCH (nap room and address bar) 	*/
// Words that only match as whole words: states, and the relative and absolute dates of an entry.
// Typing part of a word ("fri", "pm") searches titles and addresses only, so dates don't flood the results.
var SEARCH_INDEX = new WeakMap();
function getSearchIndex(t) {
	if (SEARCH_INDEX.has(t)) return SEARCH_INDEX.get(t);
	var words = new Set();
	var add = list => list.forEach(w => words.add(w));
	// the words the pages use ("Snoozed", "Due now", "Back on time", "Back early"), then the old ones, so they still work
	if (!t.opened) add(['snoozed', 'sleeping', 'asleep', 'napping']);
	if (!t.opened && !t.paused && !t.startUp && t.wakeUpTime && t.wakeUpTime <= Date.now()) add(['due']);
	if (!t.opened && t.repeat) add(['recurring', 'repeating', 'repeat', 'every']);
	if (!t.opened && t.paused) add(['paused']);
	if (!t.opened && t.startUp) add(['startup', 'start', 'launch']);
	if (t.opened) add(['history', 'back', 'woke', 'awake']);
	if (t.opened && t.deleted) add(['removed', 'deleted']);
	if (t.opened && !t.deleted && t.opened < t.wakeUpTime) add(['early', 'manually']);
	if (t.opened && !t.deleted && t.opened >= t.wakeUpTime) add(['on_time']);
	if (t.tabs) add([t.selection ? 'selection' : 'window']);
	['wakeUpTime', 'timeCreated', 'modifiedTime'].forEach(type => add(getTimeGroup(t, type, true)));
	// the same in the language of the pages: each word above (and each relative date) has its list
	var terms = getSearchTerms();
	[...words].forEach(w => terms[w] && add(terms[w]));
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
// The words above in the language of the pages, by the English word they go with. A phrase becomes one word ("due_now").
var SEARCH_TERMS;
function getSearchTerms() {
	if (SEARCH_TERMS) return SEARCH_TERMS;
	var list = s => s.toLowerCase().split(',').map(w => w.trim().replace(/\s+/g, '_')).filter(Boolean);
	SEARCH_TERMS = {
		snoozed: t('core_search_snoozed'), due: t('core_search_due'), recurring: t('core_search_recurring'), paused: t('core_search_paused'),
		startup: t('core_search_startup'), history: t('core_search_history'), removed: t('core_search_removed'), early: t('core_search_early'),
		on_time: t('core_search_on_time'), window: t('core_search_window'), selection: t('core_search_selection'),
		last_week: t('core_search_last_week'), yesterday: t('core_search_yesterday'), today: t('core_search_today'), tomorrow: t('core_search_tomorrow'),
		this_week: t('core_search_this_week'), next_week: t('core_search_next_week'), later: t('core_search_later'),
	};
	for (var k in SEARCH_TERMS) SEARCH_TERMS[k] = list(SEARCH_TERMS[k]);
	return SEARCH_TERMS;
}
function getSearchWords(query) {
	query = query.toLowerCase()
		.replace(/\b(this|next|last) week\b/g, '$1_week')
		.replace(/\bnext (startup|launch)\b/g, 'startup')
		.replace(/\bon time\b/g, 'on_time')
		.replace(/\bdue now\b/g, 'due');
	// the phrases of the language of the pages ("next week" is done above already)
	Object.values(getSearchTerms()).flat().filter(w => w.includes('_')).forEach(p => {
		var spaced = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, ' ');
		query = query.replace(new RegExp('(^|\\s)' + spaced + '(?=\\s|$)', 'g'), '$1' + p);
	});
	return query.split(/\s+/).filter(Boolean);
}
// Every word has to be found somewhere: the title or address, a tab inside a window, or the whole-word list above
function searchEntry(t, words) {
	var index = getSearchIndex(t);
	return words.every(w => index.text.includes(w) || index.tabs.some(lt => lt.includes(w)) || index.words.has(w));
}

// "www.github.com" and "github.com" are the same site
var getSite = url => { var h = url && getHostname(url); return h ? h.replace(/^www\./, '') : undefined };

// the groups an entry belongs to in the nap room; with searchQuery, every relative date that fits (for search words)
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

// "1. Tomorrow Morning" -> "Tomorrow morning". The user's own labels are left as they wrote them.
var WEEKDAYS = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/g;
// An option in the right-click menu: the popup's words. In the middle of a sentence ("Snooze tomorrow morning"),
// a small first letter, except for a day's name. Other languages write their names as they're shown.
function menuLabel(c, inSentence) {
	var label = sayLabel(c.name || c.label, !!c.custom);
	if (!inSentence || !ENGLISH_WORDS || /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.test(label)) return label;
	return label.charAt(0).toLowerCase() + label.slice(1);
}
function sayLabel(label, custom) {
	label = String(label || '').replace(/^\d+\.\s*/, '');
	if (custom || !ENGLISH_WORDS) return label;
	var s = label.toLowerCase().replace(/^everyday\b/, 'every day').replace(WEEKDAYS, d => d.charAt(0).toUpperCase() + d.slice(1));
	return s.charAt(0).toUpperCase() + s.slice(1);
}

// "in 1 h 10 min", "in 21 h", "in 5 days", "due 2 h ago"
function relText(ms) {
	var diff = ms - Date.now(), m = Math.round(Math.abs(diff) / 60000);
	if (m < 1) return t('nap_rel_now');
	var s = m < 60 ? tn('nap_dur_min', m) : m < 600 ? (m % 60 ? t('nap_dur_h_min', Math.floor(m / 60), m % 60) : tn('nap_dur_h', Math.floor(m / 60))) : m < 2880 ? tn('nap_dur_h', Math.round(m / 60)) : tn('nap_dur_days', Math.round(m / 1440));
	return diff < 0 ? t('nap_rel_due_ago', s) : t('nap_rel_in', s);
}
