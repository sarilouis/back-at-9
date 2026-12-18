// The time rail: a horizontal line from now into the future, split into equal-width segments
// (Today, Tomorrow, This week, Next week, Later). Inside each segment time runs in a straight line,
// so an hour today and a month from now are both readable, and the segment names never collide.
// Snoozed tabs sit on the rail as small chips; chips that would touch merge into a stack with a count.
// Used by the popup and the nap room ("Snoozed tabs"). Needs dayjs. Styles are in styles/common.css (.rail).

var RAIL_CHIP = 18;     // px, the width of one chip on the rail
var RAIL_GAP = 3;       // px, chips closer than RAIL_CHIP + RAIL_GAP merge into a stack

// The segments for `now`, using the same day and week boundaries as the nap room's groups (getTimeGroup).
// A segment that has no time left in it (This week on the last day of the week) is left out.
// `last` (a time in ms) stretches Later so the furthest tab fits; Later always covers at least 30 days.
function railSegments(now = dayjs(), last = 0) {
	var tomorrow = now.add(1, 'd').startOf('d'), dayAfter = now.add(2, 'd').startOf('d');
	var nextWeek = now.add(1, 'week').startOf('week'), weekAfter = now.add(2, 'week').startOf('week');
	var laterEnd = Math.max(weekAfter.add(30, 'd').valueOf(), last || 0);
	var segs = [
		{key: 'today', label: t('rail_today'), short: t('rail_today'), start: now.valueOf(), end: tomorrow.valueOf()},
		{key: 'tomorrow', label: t('rail_tomorrow'), short: now.add(1, 'd').format('ddd'), start: tomorrow.valueOf(), end: dayAfter.valueOf()},
		{key: 'this_week', label: t('rail_this_week'), short: t('rail_this_week_short'), start: dayAfter.valueOf(), end: nextWeek.valueOf()},
		{key: 'next_week', label: t('rail_next_week'), short: t('rail_next_week_short'), start: Math.max(nextWeek.valueOf(), dayAfter.valueOf()), end: weekAfter.valueOf()},
		{key: 'later', label: t('rail_later'), short: t('rail_later'), start: weekAfter.valueOf(), end: laterEnd},
	];
	return segs.filter(s => s.end > s.start);
}

// Where a time sits on the rail, from 0 (now) to 1 (the end of Later). Past times sit at 0, times past the end at 1.
function railX(time, segs) {
	var n = segs.length;
	if (time <= segs[0].start) return 0;
	for (var i = 0; i < n; i++) {
		var s = segs[i];
		if (time < s.end) return (i + (time - s.start) / (s.end - s.start)) / n;
	}
	return 1;
}

// Group items ({x: 0..1, ...}) into stacks so no two chips overlap at `width` px.
function railCluster(items, width) {
	var sorted = items.slice().sort((a, b) => a.x - b.x), out = [];
	sorted.forEach(it => {
		var px = it.x * width, last = out[out.length - 1];
		if (last && px - last.px < RAIL_CHIP + RAIL_GAP) {
			last.items.push(it);
			last.px = (last.px * (last.items.length - 1) + px) / last.items.length;
		} else out.push({px, items: [it]});
	});
	return out;
}

// Build a rail element.
//   tabs:   snoozed entries to show as chips ({id, title, url, tabs, wakeUpTime, startUp})
//   target: a time (ms) to mark with the tab being snoozed, or null; 'startup' for on next startup
//   label:  text for the target marker (e.g. "Tue @ 9:00 am")
//   width:  px; defaults to the container's width when rendered with renderRail
//   icon:   favicon url for the target marker
//   counts: show how many entries a stack holds; without it a stack shows its first icon, drawn as a pile
//   onChipClick(items): called when a chip or stack is clicked
function buildRail({tabs = [], target = null, label = '', icon = '', width = 360, now = dayjs(), compact = false, counts = true, onChipClick} = {}) {
	var sleepingTabs = tabs.filter(t => !t.opened);
	var last = Math.max(0, ...sleepingTabs.filter(t => !t.startUp).map(t => t.wakeUpTime || 0), typeof target === 'number' ? target : 0);
	var segs = railSegments(now, last);
	var rail = Object.assign(document.createElement('div'), {className: 'rail' + (compact ? ' compact' : '')});
	rail.style.width = width + 'px';
	rail.append(Object.assign(document.createElement('div'), {className: 'rail-line'}));

	// segment labels and dividers
	segs.forEach((s, i) => {
		var seg = Object.assign(document.createElement('div'), {className: 'rail-seg'});
		seg.style.left = (i / segs.length * 100) + '%';
		seg.style.width = (100 / segs.length) + '%';
		seg.dataset.key = s.key;
		seg.append(Object.assign(document.createElement('span'), {className: 'rail-seg-label', textContent: width / segs.length < 64 ? s.short : s.label}));
		rail.append(seg);
	});
	var nowMark = Object.assign(document.createElement('div'), {className: 'rail-now', title: t('rail_now')});
	rail.append(nowMark);

	// chips: entries that wake on startup sit before now; the rest by time
	var items = sleepingTabs.map(t => ({x: t.startUp ? 0 : railX(t.wakeUpTime, segs), t}));
	railCluster(items, width).forEach(c => {
		var chip = Object.assign(document.createElement('button'), {className: 'rail-chip' + (c.items.length > 1 ? ' stack' : '')});
		chip.style.left = Math.min(Math.max(c.px, RAIL_CHIP / 2), width - RAIL_CHIP / 2) + 'px';
		var first = c.items[0].t;
		if (c.items.length > 1 && counts) {
			chip.textContent = c.items.length;
		} else {
			var img = Object.assign(document.createElement('img'), {src: first.tabs ? '../icons/choices/window.svg' : getFaviconUrl(first.url), alt: ''});
			img.onerror = _ => img.src = '../icons/unknown.svg';
			chip.append(img);
		}
		chip.title = c.items.map(i => `${i.t.title} · ${i.t.startUp ? t('rail_on_startup') : t('rail_chip_when', dayjs(i.t.wakeUpTime).format(t('rail_fmt_day')), dayjs(i.t.wakeUpTime).format(getHourFormat(true)))}`).join('\n');
		chip.setAttribute('aria-label', chip.title);
		if (onChipClick) chip.onclick = _ => onChipClick(c.items.map(i => i.t));
		else chip.tabIndex = -1;
		rail.append(chip);
	});

	// the target: where the tab being snoozed will land
	if (target !== null) {
		var tg = Object.assign(document.createElement('div'), {className: 'rail-target'});
		var x = target === 'startup' ? 0 : railX(target, segs);
		tg.style.left = (x * 100) + '%';
		tg.classList.toggle('right', x > .7);
		var flag = Object.assign(document.createElement('div'), {className: 'rail-target-flag'});
		if (icon) {
			var ti = Object.assign(document.createElement('img'), {src: icon, alt: ''});
			ti.onerror = _ => ti.src = '../icons/unknown.svg';
			flag.append(ti);
		}
		flag.append(document.createElement('span'));
		setFlagLabel(flag.lastChild, label);
		tg.append(flag);
		rail.append(tg);
	}
	rail.segments = segs;
	return rail;
}

// Move an existing rail's target without rebuilding the rail (for hovering the popup's options)
// The flag's text, set like the popup's options: the day in the body font, the time in the time font
// ("15 Jan" + "@ 9:00 am"; "Next startup" is all day)
function setFlagLabel(span, label) {
	var at = label.indexOf('@'), day = at < 0 ? label : label.slice(0, at).trim(), time = at < 0 ? '' : label.slice(at);
	span.replaceChildren();
	if (day) span.append(Object.assign(document.createElement('span'), {className: 'flag-day', textContent: day}));
	if (day && time) span.append(' ');
	if (time) span.append(Object.assign(document.createElement('span'), {className: 'flag-time', textContent: time}));
}
function moveRailTarget(rail, target, label) {
	var tg = rail && rail.querySelector('.rail-target');
	if (!tg) return;
	var x = target === null || target === 'startup' ? 0 : railX(target, rail.segments);
	tg.style.left = (x * 100) + '%';
	tg.classList.toggle('hidden', target === null);
	setFlagLabel(tg.querySelector('.rail-target-flag > span'), label);
	fitRailFlag(rail, tg, x);
}

// Keep the target's flag inside the rail. Its tail sits on the target, sliding toward the flag's right end near the
// end of the rail. Both the target and the flag ease to their new places with the same timing, so the flag never pokes
// out past the rail on its way (which would widen the popup and make it jump).
function fitRailFlag(rail, tg, x) {
	var flag = tg.querySelector('.rail-target-flag'), w = rail.offsetWidth, fw = flag && flag.offsetWidth;
	if (!w || !fw) return;
	var px = x * w, off = Math.max(Math.min(-10, w + 10 - px - fw), -px - 10);
	tg.classList.remove('right');
	tg.classList.add('fitted');
	flag.style.left = off.toFixed(1) + 'px';
	// the corner the tail leaves square: bottom left, bottom right at the far end, or none in between
	flag.classList.toggle('tail-right', -off >= fw - 10.5);
	flag.classList.toggle('tail-mid', off < -10 && -off < fw - 10.5);
}

// Render into a container, sized to it
function renderRail(container, opts = {}) {
	// clientWidth includes the padding; the rail sits inside it
	var cs = getComputedStyle(container);
	var inner = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
	var rail = buildRail(Object.assign({width: Math.max(inner, 240)}, opts));
	container.replaceChildren(rail);
	var tg = rail.querySelector('.rail-target');
	if (tg && opts.target !== null && opts.target !== undefined) fitRailFlag(rail, tg, opts.target === 'startup' ? 0 : railX(opts.target, rail.segments));
	return rail;
}
