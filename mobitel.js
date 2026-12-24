// Ono što Godot na mobitelu ne radi sam: zvuk uz tihi način, puni zaslon, rub zaslona i vibracija.
// Učitava se prije index.js, jer mora vidjeti svaki AudioContext. Igra ga zove kroz skripte/preglednik.gd.
(function () {
	const konteksti = [];
	const samostalno = matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
	const iphone = /iPhone|iPod/.test(navigator.userAgent);
	const ios = iphone || /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	const probaj = (f) => { try { const p = f(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* preglednik to ne dopušta */ } };

	// Zvuk. Bez ovoga prekidač za tihi način na iPhoneu utiša cijeli Web Audio.
	const sesija = 'audioSession' in navigator;
	if (sesija) probaj(() => { navigator.audioSession.type = 'playback'; });
	for (const ime of ['AudioContext', 'webkitAudioContext']) {
		const Izvorni = window[ime];
		if (Izvorni) window[ime] = class extends Izvorni { constructor(...a) { super(...a); konteksti.push(this); } };
	}
	// Stariji iOS nema audioSession: tihi <audio> u petlji prebaci stranicu u isti način.
	let tisina = null;
	function pusti_tisinu() {
		if (sesija || !ios) return;
		if (!tisina) {
			const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer);
			[[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']].forEach(([i, s]) => [...s].forEach((c, k) => { b[i + k] = c.charCodeAt(0); }));
			v.setUint32(4, 36 + n, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
			v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); v.setUint32(40, n, true);
			tisina = document.createElement('audio');
			tisina.setAttribute('playsinline', '');
			tisina.loop = true;
			tisina.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
		}
		if (tisina.paused) probaj(() => tisina.play());
	}
	function nastavi() {
		for (const c of konteksti) if (c.state !== 'running' && c.state !== 'closed') probaj(() => c.resume());
	}
	function stani() {
		for (const c of konteksti) if (c.state === 'running') probaj(() => c.suspend());
		if (tisina) tisina.pause();
	}
	document.addEventListener('visibilitychange', () => (document.hidden ? stani() : nastavi()));
	addEventListener('pageshow', nastavi);

	// Puni zaslon smije se tražiti tek kad prst ode sa zaslona, a igra javlja već na pritisak.
	const korijen = document.documentElement;
	const trazi = korijen.requestFullscreen || korijen.webkitRequestFullscreen;
	const moze = !samostalno && !iphone && !!trazi && (document.fullscreenEnabled || document.webkitFullscreenEnabled) === true;
	const pun = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
	let ceka = null;
	const smije = () => !!navigator.userActivation && navigator.userActivation.isActive;
	function udji() {
		if (!moze || pun()) return;
		probaj(() => Promise.resolve(trazi.call(korijen, { navigationUI: 'hide' })).then(() => screen.orientation.lock('landscape')));
	}
	function izadji() {
		if (pun()) probaj(() => (document.exitFullscreen || document.webkitExitFullscreen).call(document));
	}
	const uspravno = () => innerHeight > innerWidth && navigator.maxTouchPoints > 0;

	// Prst se smije računati tek na kraju dodira; pointerdown i touchstart ne daju dopuštenje.
	for (const vrsta of ['touchend', 'pointerup', 'click', 'keydown']) {
		addEventListener(vrsta, () => {
			pusti_tisinu();
			nastavi();
			const f = ceka;
			ceka = null;
			if (f) f();
			else if (vrsta === 'touchend' && uspravno()) udji();
		}, { capture: true, passive: true });
	}
	for (const vrsta of ['gesturestart', 'contextmenu', 'selectstart', 'dblclick']) {
		addEventListener(vrsta, (e) => e.preventDefault(), { passive: false });
	}

	window.sculta = {
		// Širina stranice i rubovi koje zauzimaju zarez i donja crta, u CSS pikselima.
		mjere() {
			const s = getComputedStyle(document.getElementById('rub'));
			return [innerWidth, s.paddingLeft, s.paddingTop, s.paddingRight, s.paddingBottom].map(parseFloat).join(',');
		},
		zvuk: () => (konteksti.some((c) => c.state === 'running') ? 1 : 0),
		zaslon: () => (moze ? (pun() ? 2 : 1) : 0),
		uputa: () => (iphone && !samostalno ? 1 : 0),
		puni(da) {
			const f = da ? udji : izadji;
			if (smije()) f();
			else ceka = f;
		},
		vibriraj(ms) { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); },
	};
}());
