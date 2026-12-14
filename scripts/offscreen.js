chrome.runtime.onMessage.addListener(msg => {
	if (!msg || !msg.playSound) return;
	var audio = new Audio(chrome.runtime.getURL(msg.playSound));
	audio.onended = audio.onerror = _ => window.close();
	audio.play().catch(_ => window.close());
});
