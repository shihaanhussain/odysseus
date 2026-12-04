// Live previews: plays the skill's own film (picture.js) on a style's picture. m = [build, seed, camera, size, boil, drawings a second, calm]
window.MOTION = (() => {
  /*PICTURE_STYLE*/
  const NAMES = { rack: 'pulled into focus', paint: 'painted on, big strokes first', wash: 'bled in wet', line: 'drawn in line, then coloured', tiles: 'laid piece by piece', inks: 'printed one ink at a time', rake: 'raked by a moving light', pixel: 'sharpened block by block', panels: 'slid in panel by panel', tape: 'tuned in from tape', scan: 'scanned in', ignite: 'lit up part by part', cut: 'laid down as cut pieces', glass: 'lit pane by pane', stop: 'lit and nudged frame by frame' };
  const CAM = { push: 'moves slowly in', pull: 'moves slowly back', rise: 'tilts or rises up', sink: 'tilts or sinks down', pan: 'moves to the right', panl: 'moves to the left', zoomin: 'zooms in', zoomout: 'zooms out', snap: 'snaps in on the subject', orbit: 'circles the subject', whip: 'whips across', vertigo: 'moves in while the lens widens', hand: 'is held in the hand', lock: 'does not move', drift: 'floats gently' };
  const here = document.currentScript.src;
  let code = null;
  const load = () => code || (code = new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('picture.js', here).href; s.onload = ok; s.onerror = no; document.head.append(s) }).catch(e => { code = null; throw e }));
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  let live = null;
  const stop = () => { if (live) { live.off(); live = null } };
  // plays once in box (a positioned element that already shows the picture), then leaves the picture
  async function play(box, src, m, { seconds = 9, width = 960, onend, onstart } = {}) {
    stop();
    const [build, seed, camera, size, boil, rate, still] = m, me = live = { on: true, off() { me.on = false; cancelAnimationFrame(me.raf); if (me.cv) me.cv.remove(); if (me.film) me.film.end(); if (onend) onend() } };
    try {
      await load();
      if (!me.on) return;
      const w = Math.round(Math.min(width, Math.max(320, box.clientWidth * Math.min(devicePixelRatio || 1, 1.5)))), h = Math.round(w * box.clientHeight / box.clientWidth) || Math.round(w * 9 / 16), cv = me.cv = document.createElement('canvas');
      cv.className = 'motion'; cv.setAttribute('aria-hidden', 'true');
      const ST = m[7] ? { seconds, seed, size, boil, depth: .7, shots: [{ src, build: 'rack', built: 1, from: 0, to: seconds, camera: m[7] }] } : pictureStyle({ name: '', build, seed, camera, size, boil, recipe: still ? 'building' : '', bed: 'wind', music: {} }, [src], seconds);
      const film = me.film = picture(cv, { ...ST, w, h });
      await film.ready;
      if (!me.on) { film.end(); return }
      film.draw(0); box.append(cv); if (onstart) onstart();
      let t0 = 0, last = -1;
      const tick = now => {
        if (!me.on) return;
        if (!t0) t0 = now;
        const t = (now - t0) / 1000;
        if (t >= seconds - .4 || !cv.isConnected) { if (live === me) stop(); return }
        const k = Math.floor(t * Math.min(rate, 30));
        if (k !== last) { last = k; film.draw(k / Math.min(rate, 30)) }
        me.raf = requestAnimationFrame(tick);
      };
      me.raf = requestAnimationFrame(tick);
    } catch (e) { if (live === me) stop() } // no WebGL2: the picture stays
  }
  // a style page: plays once when it opens, and again on the button
  function hero(box, src, m, btn, say) {
    say.textContent = m[7] ? 'Played as a film, the camera ' + (CAM[m[7]] || 'moves') + '.' : 'In a film, this picture is ' + NAMES[m[0]] + '.';
    const go = () => play(box, src, m, { onstart() { btn.textContent = 'Stop' }, onend() { btn.textContent = 'Play again' } });
    btn.hidden = false;
    btn.onclick = () => { if (live) stop(); else { btn.textContent = 'Loading'; go() } };
    if (!calm()) { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); setTimeout(go, 700) } }, { threshold: .5 }); const start = () => io.observe(box); document.readyState === 'complete' ? start() : addEventListener('load', start) }
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop() });
  }
  return { play, stop, hero, calm, NAMES };
})();
