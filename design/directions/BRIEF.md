# Pillowtab design-language brief (shared by all four directions)

Pillowtab is a free, open-source browser extension (Chrome, Edge, Firefox) that snoozes tabs and
windows: it closes them now and reopens them at a chosen time. It's a fork of the unmaintained
Snoozz. The owner wants a full UI revamp: a design language of its own, clearly NOT the old look.

## The old look (move away from it)

See `store/screenshot-1-popup.png`, `store/screenshot-2-nap-room.png`,
`store/screenshot-3-nap-room-dark.png`, `store/screenshot-4-settings-dark.png`, and `html/`, `styles/`.
Orange-to-pink gradient app icon with a pillow and "zz", grey rounded cards, black bold system
text, multicolour clip-art icons per snooze option, tracked-caps grey labels, a zigzag page
background, a pink underline under section titles. Anything that keeps that feel is a miss.

## What the product must show (read `docs/features.md` for the exact behaviour and labels)

- **Popup** (~400px wide): "Snooze what?" targets This Tab / Window / Selected + preview of what
  will be snoozed; "When?" ten presets numbered 1-9, 0 (On Next Startup, In One Hour, This Morning,
  This Evening/Tonight, Tomorrow Morning, Tomorrow Evening, Saturday, Next Monday, Next Week, Next
  Month), each with its wake date/time, some with a Morning/Evening modifier, disabled ones greyed;
  Choose your own time; Repeat; footer with link to the nap room, "waking up today" count,
  keyboard-shortcut hint, settings. Plus the snoozing animation state.
- **Nap room** (full tab): search, filters (Sleeping, Repeating, Windows, History, by site), entries
  grouped by when they wake (Today, Tomorrow, This Week, Later…), each with favicon, title,
  "started napping" time, wake time, actions (wake now, menu, delete), window entries that expand
  to their tabs, wake-all per group, an empty state, and History.
- **Settings page** (full tab): morning/evening times, theme (light/dark/system), 12/24h, week start,
  notifications + chime, close-popup-automatically, right-click menu, keyboard shortcuts,
  import/export.
- **Rise-and-shine page** (shown when a tab wakes and needs a page) and the **wake-up notification**.
- **Toolbar icon** (16, 32, 48, 128 px, with the "waking today" badge) and the **logo/app icon**.
- **Chrome Web Store**: 1280x800 screenshots (at least 2) and the 440x280 promo tile.
- **Motion**: the snooze moment (tab put to bed), the wake moment, small transitions. Respect
  prefers-reduced-motion.
- **Sound**: the wake-up chime (and optionally a soft snooze sound).
- **Voice**: how the UI talks — labels, empty states, notification text, error text.
- **Light AND dark themes** for every surface.

## Tools

**Nano Banana 3 (Google image model)** is available through a helper script. Use it for mood
imagery, illustration and icon/logo concepts, store-screenshot backgrounds, and anything raster:

    python "C:/Users/saril/AppData/Local/Temp/claude/s/757050920071/scratchpad/nb.py" OUT.webp "prompt" [aspect] [--ref IMG ...]

- aspect: 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9. `.webp`/`.jpg` output is compressed (keep pages
  light — always use .webp). `--ref` passes reference images, e.g. to keep a character or style
  consistent, or to redraw something.
- Run calls ONE AT A TIME (other agents share the quota; the script retries 429s). About 6 to 12
  images is a good budget; each costs ~15 cents. Don't print or touch credential files.
- Never ask the model for UI screenshots to stand in for mockups: the mockups are built in HTML/CSS.
  Look at what you generate (Read the image) and regenerate or drop weak ones.
- Nano Banana is bad at small text in images; keep text out of generated images.

Python is 3.9 with Pillow; ffmpeg and Node 26 are available if useful.

## What to deliver

Write everything into your own folder `design/directions/<slug>/` (and only there):

1. `index.html` — one page presenting the whole direction. It will be published as part of a
   multi-file web page under a strict content security policy, so:
   - Images only from your own folder by relative path (`img/…`); no remote images. Fonts from
     Google Fonts are fine. Scripts inline only. No fetch to other hosts.
   - Sound must be synthesized with the Web Audio API and played only from a click handler (no
     audio files needed; if you do make one, use .mp3/.wav in your folder).
   - Viewers may set `data-theme="dark"` or `"light"` on `<html>`, or nothing (follow system).
     The page itself must read well in both; but ALSO give each mockup its own light/dark toggle
     or show both side by side so the direction's two themes can be compared.
   - Must work at 720px wide and on a phone (mockups may scale down or scroll sideways in a
     `.scroll` container).
   - Include a small "← All directions" link to `../index.html` at the top.
2. `img/` — your generated images (webp).
3. `summary.md` — under 150 words: direction name, one-line idea, the 3-colour core palette with
   hex, fonts, and the single strongest reason to pick it and the biggest risk.

The page should contain, in this order:
1. Name and the idea in two sentences, with the hero mood image.
2. **Foundations**: colour tokens for light and dark (swatches with hex and token names),
   typography (Google Fonts, scale), radius/spacing/elevation, iconography (draw the 14 snooze
   option icons — startup, in an hour, this morning, this evening, tomorrow morning, tomorrow
   evening, Saturday, next Monday, next week, next month, custom time, repeat, window, selection —
   as inline SVG in the direction's style), and the **logo/app icon** as inline SVG at 128, 48,
   32, 16 px plus the toolbar badge. Nano Banana concepts may inform the logo, but the shipped
   icon is the SVG.
3. **Mockups** built in real HTML/CSS with believable sample data: popup (normal + snoozing
   animation state), nap room (with a window entry expanded, plus the empty state), settings,
   rise-and-shine page, wake-up notification. Light and dark.
4. **Store**: two 1280x800 screenshot compositions and the 440x280 promo tile (HTML compositions,
   shown scaled down), using your art.
5. **Motion**: live demos of snooze and wake with a Replay button.
6. **Sound**: play buttons for the wake chime (and snooze sound), with a line on the idea.
7. **Voice**: a short table of before (current copy) → after.
8. **Why / trade-offs**: why this suits Pillowtab, what it risks, how hard it is to build in the
   existing plain HTML/CSS/JS extension.

Quality bar: this is for a founder choosing a brand. It should look like a top studio's pitch,
not a template. Avoid generic AI-design tells (purple gradients, glassmorphism everywhere, emoji as
icons, tracked-caps eyebrow labels, 01/02/03 numbering, Inter-on-pale-grey everything). Labels in
sentence case. Make the four directions genuinely different from each other — yours is described
in your prompt; stay inside it.

Do not modify anything outside your folder. Do not commit. When done, reply with your summary.md
content and the list of files you wrote.
