chrome.runtime.onMessage.addListener(async msg => {
	if (msg.logOptions) sendToLogs(msg.logOptions);
	if (msg.wakeUp) await wakeUpTask();
	if (msg.close) setTimeout(_ => {
		if (msg.tabId) chrome.tabs.remove(msg.tabId);
		if (msg.windowId) chrome.windows.remove(msg.windowId);
		sendMessage({closePopup: true});
	}, msg.delay || 2000);
});
chrome.storage.onChanged.addListener(async (changes, area) => {
	if (area === 'sync') return onSyncAreaChanged(changes);
	if (changes.syncConfig) {
		SYNC_ME = changes.syncConfig.newValue && changes.syncConfig.newValue.device;
		await scheduleSyncTick(changes.syncConfig.newValue && changes.syncConfig.newValue.on);
		await onSyncConfigChanged(changes.syncConfig);
	}
	if (changes.snoozed || changes.snoozedOptions) scheduleSync();
	if (changes.snoozedOptions) {
		await setUpContextMenus(changes.snoozedOptions.newValue.contextMenu);
		updateBadge(null, changes.snoozedOptions.newValue.badge);
		if (changes.snoozedOptions.oldValue && changes.snoozedOptions.newValue.history !== changes.snoozedOptions.oldValue.history) await wakeUpTask();
		if (!changes.snoozedOptions.oldValue || changes.snoozedOptions.newValue.backup !== changes.snoozedOptions.oldValue.backup) await scheduleBackups(changes.snoozedOptions.newValue.backup);
	}
	if (changes.snoozed) {
		await updateBadge(changes.snoozed.newValue);
		await wakeUpTask(changes.snoozed.newValue);
	}
});

if (chrome.notifications) chrome.notifications.onClicked.addListener(async id => {
	await chrome.notifications.clear(id)
	if (id === '_wakeUpNow') return await wakeUpTask();
	var t = await getSnoozedTabs(id);
	if (t && t.id && id && id.length) {
		var found = t.tabs ? await findTabAnywhere(null, t.id) : await findTabAnywhere(t.url);
		if (found && found.id && found.windowId) {
			try {
				await chrome.windows.update(found.windowId, {focused: true});
				if (t.tabs) {
					var winTabs = await getTabsInWindow();
					await chrome.tabs.update(winTabs[0] && winTabs[0].id ? winTabs[0].id : found.id, {active: true});
				} else {
					await chrome.tabs.update(found.id, {active: true});
				}
				return;
			} catch (e) {}
		}
	}
	await openExtensionTab('html/nap-room.html');
});

async function wakeUpTask(cachedTabs) {
	var tabs = cachedTabs || await getSnoozedTabs();
	if (!tabs || !tabs.length || tabs.length === 0) return;
	// the browser doesn't keep the badge across restarts, and "waking up today" changes at midnight
	await updateBadge(tabs);
	await cleanUpHistory(tabs);
	if (sleeping(tabs).length === 0) {
		bgLog(['No tabs are asleep'],['pink'], 'pink');
		return chrome.alarms.clear('wakeUpTabs');
	}
	await setNextAlarm(tabs);
}

var debounce;
async function setNextAlarm(tabs) {
	var next = sleeping(tabs).filter(t => t.wakeUpTime && !t.paused);
	next = next.length ? next.reduce((t1,t2) => t1.wakeUpTime < t2.wakeUpTime ? t1 : t2) : undefined;
	if (!next) return;
	if (next.wakeUpTime <= dayjs().valueOf()) {
		clearTimeout(debounce)
		// read the tabs again when the timer fires: saving the copy from 3 seconds ago would undo changes made since
		debounce = setTimeout(async _ => wakeMeUp(await getSnoozedTabs()), 3000)
		// with sync, a due tab can be waiting for another device to bring it back: look again in a minute
		await createAlarm(dayjs().add(1, 'm').valueOf(), false);
	} else {
		var oneHour = dayjs().add(1, 'h').valueOf();
		bgLog(['Next tab waking up:', next.id, 'at', dayjs(next.wakeUpTime).format('HH:mm:ss DD/MM/YY')],['','green','','yellow'])
		await createAlarm(next.wakeUpTime < oneHour ? next.wakeUpTime : oneHour, next.wakeUpTime < oneHour);
	}
}

async function wakeMeUp(tabs) {
	var now = dayjs().valueOf();
	// with sync on, a due tab comes back on the device you're using, or on every device (Settings › Sync)
	var ctx = await getWakeContext();
	var wakingUp = t => !t.paused && !t.opened && (t.url || (t.tabs && t.tabs.length && t.tabs.length > 0)) && t.wakeUpTime && t.wakeUpTime <= now && bringsBackHere(t, ctx, now);
	var tabsToWakeUp = tabs.filter(wakingUp);
	if (tabsToWakeUp.length === 0) return;
	bgLog(['Waking up tabs', tabsToWakeUp.map(t => t.id).join(', ')], ['', 'green'], 'yellow');
	tabs.filter(wakingUp).filter(t => !t.repeat).forEach(t => t.opened = now);
	for (var s of tabs.filter(wakingUp).filter(t => t.repeat)) {
		var next = await calculateNextSnoozeTime(s.repeat);
		s.wakeUpTime = next.valueOf();
	}
	await saveTabs(tabs);

	// with Settings › Coming back set to a new window, everything coming back now shares one (one per private or not)
	var batch = {};
	for (var s of tabsToWakeUp) s.tabs ? (s.selection ? await openSelection(s, true, batch) : await openWindow(s, true)) : await openTab(s, null, true, batch);
}

// Start-up and quick changes in settings can rebuild the menu several times at once. One rebuild's removeAll()
// then lands between another's create() calls (duplicate ids, or old items left behind), so run them one at a time.
var contextMenuQueue = Promise.resolve();
function setUpContextMenus(cachedMenus) {
	return contextMenuQueue = contextMenuQueue.catch(_ => {}).then(_ => buildContextMenus(cachedMenus));
}
async function buildContextMenus(cachedMenus) {
	var cm = cachedMenus || await getOptions('contextMenu');
	// every choice unticked in settings: take the menu away
	if (Array.isArray(cm) && cm.length === 0) return chrome.contextMenus.removeAll();
	if (!cm || !cm.length || cm.length === 0) return;
	var choices = await getChoices();
	// leave out custom options that have since been deleted
	cm = cm.filter(id => choices[id]);
	if (cm.length === 0) return chrome.contextMenus.removeAll();
	// 'page' covers a right-click anywhere on the page that isn't a link (or selected text, an image...)
	var contexts = getBrowser() === 'firefox' ? ['link', 'page', 'tab'] : ['link', 'page'];
	if (cm.length === 1) {
		await chrome.contextMenus.removeAll();
		await chrome.contextMenus.create({
			id: cm[0], 
			contexts: contexts, 
			title: t('bg_menu_snooze_choice', menuLabel(choices[cm[0]], true)), 
			documentUrlPatterns: ['<all_urls>'],
			...(getBrowser() === 'firefox') ? {icons: {32: `../icons/choices/${choices[cm[0]].icon || cm[0]}.svg`}} : {}
		});
	} else {
		await chrome.contextMenus.removeAll();
		await chrome.contextMenus.create({id: 'backat9', contexts: contexts, title: t('bg_menu_snooze'), documentUrlPatterns: ['<all_urls>']})
		for (var o of cm) await chrome.contextMenus.create({
			parentId: 'backat9',
			id: o, 
			contexts: contexts,
			title: menuLabel(choices[o]),
			...(getBrowser() === 'firefox') ? {icons: {32: `../icons/choices/${choices[o].icon || o}.svg`}} : {}
		});
	}
}
// Listeners are registered once, at the top level, so they still fire after the service worker restarts
chrome.contextMenus.onClicked.addListener(snoozeInBackground);
if (getBrowser() === 'firefox') chrome.contextMenus.onShown.addListener(contextMenuUpdater);
if (chrome.commands) chrome.commands.onCommand.addListener(async (command, tab) => {
	if (command === 'nap-room') return openExtensionTab('/html/nap-room.html');
	// "custom-1" to "custom-5": the first to fifth custom options, in the order Settings lists them
	if (command.startsWith('custom-')) {
		var customIds = Object.entries(await getChoices()).filter(([id, c]) => c.custom).map(([id]) => id);
		var n = parseInt(command.replace('custom-', ''));
		if (!customIds[n - 1]) return createNotification(null, t('bg_no_custom_option', n), 'icons/ext-icon-128.png', t('bg_no_custom_option_help'), true);
		command = customIds[n - 1];
	}
	tab = tab || await getTabsInWindow(true);
	await snoozeInBackground({menuItemId: command, pageUrl: tab.url}, tab)
})

/*	ADDRESS BAR: type "zz", a space, then words 	*/
// Suggests matching snoozed tabs (and tabs inside snoozed windows). Choosing one just opens the page: the entry stays
// snoozed and still comes back at its time. The first line opens Snoozed tabs with the same search.
var OMNIBOX_MAX = 8;
var escapeXml = text => String(text).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'})[c]);
// Chrome and Edge show <match>, <dim> and <url> markup; Firefox shows plain text
function omniboxText(text, words, tag) {
	if (getBrowser() === 'firefox') return text;
	var parts = words.filter(w => !w.includes('_')).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
	var pieces = parts.length ? String(text).split(new RegExp(`(${parts.join('|')})`, 'gi')) : [String(text)];
	return pieces.map((piece, i) => i % 2 ? `<match>${escapeXml(piece)}</match>` : escapeXml(piece)).join('');
}
async function getOmniboxMatches(text) {
	var words = getSearchWords(text);
	if (!words.length) return [];
	var entries = (await getSnoozedTabs()).filter(t => searchEntry(t, words));
	// snoozed ones first, soonest first, then history, most recent first
	entries.sort((a, b) => (!!a.opened - !!b.opened) || (a.opened ? b.opened - a.opened : a.wakeUpTime - b.wakeUpTime));
	var matches = [], seen = new Set();
	for (var e of entries) {
		var label = e.opened ? t('bg_omni_came_back', dayjs(e.opened).format(t('core_fmt_day_date'))) : e.paused ? t('bg_omni_paused') : (e.startUp || (e.repeat && e.repeat.type === 'startup')) ? t('bg_omni_back_at_startup', getBrowserName()) : t('bg_omni_back', formatWhen(e.wakeUpTime));
		var pages = e.tabs ? e.tabs.filter((lt, i) => words.some(w => getSearchIndex(e).tabs[i].includes(w))) : [e];
		// a window found only by its dates or state: list its tabs
		if (e.tabs && !pages.length) pages = e.tabs;
		for (var page of pages) {
			if (!page.url || seen.has(page.url)) continue;
			seen.add(page.url);
			matches.push({page, label: e.tabs ? t('bg_omni_in_window', label, e.title) : label});
		}
	}
	return matches;
}
async function omniboxInputChanged(text, suggest) {
	// Chrome and Edge: the words typed in <match>, in the sentence written as markup
	chrome.omnibox.setDefaultSuggestion({description: getBrowser() === 'firefox' ? t('bg_omni_search_quoted', text) : escapeXml(t('bg_omni_search', '\uE000')).replace('\uE000', `<match>${escapeXml(text)}</match>`)});
	await fetchHourFormat();
	var words = getSearchWords(text);
	var matches = (await getOmniboxMatches(text)).slice(0, OMNIBOX_MAX);
	suggest(matches.map(({page, label}) => ({
		content: page.url,
		description: getBrowser() === 'firefox'
			? `${page.title || page.url} (${getSite(page.url) || page.url}, ${label})`
			: `${omniboxText(page.title || page.url, words)} <dim>- ${escapeXml(label)}</dim> <url>${omniboxText(getBetterUrl(page.url), words)}</url>`
	})));
}
async function omniboxInputEntered(text, disposition) {
	var snoozedUrls = (await getSnoozedTabs()).flatMap(t => t.tabs ? t.tabs.map(lt => lt.url) : [t.url]);
	var url = snoozedUrls.includes(text) ? text : chrome.runtime.getURL(`html/nap-room.html?q=${encodeURIComponent(text)}`);
	// Firefox reader view pages are saved as about:reader; open the original page, as coming back does
	if (url.startsWith('about:reader')) url = decodeURIComponent(url.substr(url.lastIndexOf('url=') + 4));
	if (disposition === 'currentTab') {
		var [current] = await chrome.tabs.query({active: true, currentWindow: true});
		if (current) return chrome.tabs.update(current.id, {url});
	}
	chrome.tabs.create({url, active: disposition !== 'newBackgroundTab'});
}
if (chrome.omnibox) {
	chrome.omnibox.onInputChanged.addListener(omniboxInputChanged);
	chrome.omnibox.onInputEntered.addListener(omniboxInputEntered);
}

async function snoozeInBackground(item, tab) {
	var c = await getChoices(item.menuItemId);
	
	var isHref = item.linkUrl && item.linkUrl.length;
	// for a page, a tab (Firefox's tab menu) or a keyboard shortcut use the tab's own address; pageUrl isn't always that tab's
	var url = isHref ? item.linkUrl : (tab && tab.url) || item.pageUrl;
	if (!isValid({url})) return isHref
		? createNotification(null, t('bg_cant_snooze_link'), 'icons/ext-icon-128.png', t('bg_cant_snooze_link_help'), true)
		: createNotification(null, t('bg_cant_snooze_page'), 'icons/ext-icon-128.png', t('bg_cant_snooze_page_help'), true);

	var snoozeTime = c && c.time;
	if (c && ['weekend', 'monday', 'week', 'month'].includes(item.menuItemId)) snoozeTime = await getTimeWithModifier(item.menuItemId);
	if (!snoozeTime || c.disabled || dayjs().isAfter(dayjs(snoozeTime))) {
		return createNotification(null, t('bg_time_passed'), 'icons/ext-icon-128.png', c && c.name ? t('bg_time_passed_choice', sayLabel(c.name)) : t('bg_time_passed_help'), true);
	}
	// add attributes
	var startUp = item.menuItemId === 'startup' ? true : undefined;
	var title = !isHref ? tab.title : (item.linkText ? item.linkText : item.selectionText);
	var wakeUpTime = snoozeTime.valueOf();
	var pinned = !isHref && tab.pinned ? tab.pinned : undefined;
	// a page or link snoozed from a private window wakes up in a private window again
	var incognito = tab && tab.incognito ? true : undefined;
	// it comes back to the window it was snoozed from (Settings › Coming back)
	var windowId = tab && tab.windowId;
	var assembledTab = Object.assign(item, {url, title, pinned, incognito, startUp, wakeUpTime, windowId})

	var snoozed = await snoozeTab(item.menuItemId === 'startup' ? 'startup' : snoozeTime.valueOf(), assembledTab);
	
	await fetchHourFormat();	// the background never loads the 12/24-hour setting otherwise
	var what = !isHref ? (tab.title || getBetterUrl(url)) : `${title || getBetterUrl(url)}${getSite(url) && title ? ` · ${getSite(url)}` : ''}`;
	createNotification(snoozed.tabDBId, startUp ? t('bg_snoozed_until_startup', getBrowserName()) : t('bg_snoozed_until', formatWhen(wakeUpTime)), 'icons/ext-icon-128.png', what);

	if (!isHref) await chrome.tabs.remove(tab.id);
	await sendMessage({updateDash: true});
}

async function contextMenuUpdater(menu) {
	var choices = await getChoices();
	for (c of menu.menuIds) {
		if (choices[c]) await chrome.contextMenus.update(c, {enabled: !choices[c].disabled});
	}
	await chrome.contextMenus.refresh();
}

async function cleanUpHistory(tabs) {
	var h = await getOptions('history') || 365;
	var tabsToDelete = tabs.filter(t => h && t.opened && dayjs().isAfter(dayjs(t.opened).add(h, 'd')));
	if (tabsToDelete.length === 0) return;
	bgLog(['Deleting old tabs automatically:',tabsToDelete.map(t => t.id)],['','red'], 'red')
	await saveTabs(tabs.filter(t => !tabsToDelete.includes(t)));
}

async function setUpExtension() {
	await getSyncConfig();	// this device's id and name for sync, made here before a page could make a second one
	var snoozed = await getSnoozedTabs();
	if (!snoozed || !snoozed.length || snoozed.length === 0) await saveTabs([]);
	var options = await getOptions();
	options = Object.assign({}, DEFAULT_OPTIONS, options);
	options = upgradeSettings(options);
	await saveOptions(options);
	// installing or updating Back at 9 isn't a browser startup, so don't wake "on next startup" tabs
	await init(false);
}
function sendToLogs([which, p1]) {
	try {
		if (['tab', 'window', 'group', 'selection'].includes(which)) bgLog(['Snoozing a new ' + which, p1.id, 'till', dayjs(p1.wakeUpTime).format('HH:mm:ss DD/MM/YY')],['', 'green', '', 'yellow'],'green')
		if (which === 'history') bgLog(['Sending tabs to history:', p1.join(', ')], ['', 'green'], 'blue');
		if (which === 'manually') bgLog(['Waking up tabs manually:', p1.join(', ')], ['', 'green'], 'blue');
		if (which === 'delete') bgLog(['Deleting tabs manually:', p1.join(', ')], ['', 'red'], 'red');
	} catch (e) {console.log('logError', e, which, p1)}
}

async function init(browserStarted = true) {
	var allTabs = await getSnoozedTabs();
	if (browserStarted && allTabs && allTabs.length && allTabs.some(t => (t.startUp || (t.repeat && t.repeat.type === 'startup')) && !t.opened)) {
		allTabs.filter(t => (t.startUp || (t.repeat && t.repeat.type === 'startup')) && !t.opened).forEach(t => t.wakeUpTime = dayjs().subtract(10, 's').valueOf());
		await saveTabs(allTabs);
	}
	// with sync on: say this device is in use, and catch up with what changed while the browser was closed
	var sync = await getSyncConfig();
	await scheduleSyncTick(sync.on);
	if (sync.on) {
		await syncHeartbeat(true);
		await runSync();
	}
	await wakeUpTask();
	await setUpContextMenus();
	await scheduleBackups();
}

/*	SYNC (scripts/sync.js does the work) 	*/
var SYNC_ME = null;
getSyncConfig().then(c => SYNC_ME = c.device, _ => {});
// Another device changed the sync area. This browser's own writes come back here too: they change nothing.
function onSyncAreaChanged(changes) {
	if (Object.values(changes).every(c => c.newValue && SYNC_ME && c.newValue.d === SYNC_ME)) return;
	scheduleSync(500);
}
// Every few minutes: catch anything missed while the service worker was stopped, and note this device is in use
async function scheduleSyncTick(on) {
	if (!on) return chrome.alarms.clear('syncTick');
	if (!await chrome.alarms.get('syncTick')) await chrome.alarms.create('syncTick', {delayInMinutes: 5, periodInMinutes: 5});
}

// Automatic backups (Settings > Automatic backups): an hourly check, so a backup that was due while the browser was closed
// is made soon after it opens. runBackup() decides whether one is due.
async function scheduleBackups(setting) {
	if (setting === undefined) setting = await getOptions('backup');
	if (!BACKUP_EVERY[setting]) return chrome.alarms.clear('autoBackup');
	if (!await chrome.alarms.get('autoBackup')) await chrome.alarms.create('autoBackup', {delayInMinutes: 1, periodInMinutes: 60});
}

chrome.runtime.onInstalled.addListener(async details => {
	setUpExtension();
	checkToolbarTheme();
	if (details && details.reason && details.reason == 'update' && details.previousVersion && details.previousVersion != chrome.runtime.getManifest().version) {
		if (chrome.runtime.getManifest().version.search(/^\d{1,3}(\.\d{1,3}){1,2}$/) !== 0) return;		// skip if minor version
		await new Promise(r => chrome.storage.local.set({'updated': true}, r));
		if (chrome.notifications) createNotification(null, t('bg_updated'), 'icons/ext-icon-128.png', t('bg_updated_help'), true);
	}
});
chrome.runtime.onStartup.addListener(_ => { checkToolbarTheme(); init(true) });
// name this browser session early, before a popup can, so every snooze in it records the same one
getBrowserSession();
// "the window you're using", for when a tab comes back while you're in another app (getTargetWindow)
if (chrome.windows && chrome.windows.onFocusChanged) chrome.windows.onFocusChanged.addListener(rememberUsedWindow);
chrome.alarms.onAlarm.addListener(async a => {
	if (a.name === 'wakeUpTabs') await wakeUpTask();
	if (a.name === 'wakeUpWhenOnline') await wakeUpWhenOnline();
	if (a.name === 'autoBackup') await runBackup();
	if (a.name === 'syncTick') { await syncHeartbeat(); await runSync(); await wakeUpTask() }
	if (a.name === 'syncRetry') await runSync();
});
if (chrome.idle) chrome.idle.onStateChanged.addListener(async s => {
	// back at the computer: with sync, this is now the device in use, so due tabs come back here
	if (s === 'active') await syncHeartbeat(true);
	if (s === 'active' || getBrowser() === 'firefox') await wakeUpWhenOnline();
});
// Tabs woken while offline would fail to load, so wait for a connection. A service worker gets no 'online' event, so check again every minute.
async function wakeUpWhenOnline() {
	if (navigator.onLine === false) return chrome.alarms.create('wakeUpWhenOnline', {delayInMinutes: 1});
	await wakeUpTask();
}