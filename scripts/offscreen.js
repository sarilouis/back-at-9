// The offscreen document does two small jobs for the service worker (Chrome, Edge), then closes once it has none left:
// it plays the notification sound, and it says whether the browser is in dark mode (for the toolbar icon).
var playing = 0;
var closeIfIdle = _ => { if (!playing) window.close() };
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
	if (!msg) return;
	if (msg.colorScheme) {
		reply(window.matchMedia('(prefers-color-scheme: dark)').matches);
		setTimeout(closeIfIdle, 1000);
		return;
	}
	if (!msg.playSound) return;
	playing++;
	var audio = new Audio(chrome.runtime.getURL(msg.playSound));
	var done = _ => { playing--; closeIfIdle() };
	audio.onended = audio.onerror = done;
	audio.play().catch(done);
});
