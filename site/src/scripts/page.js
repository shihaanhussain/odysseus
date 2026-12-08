// All the page's behaviour, in one small script inlined at the end of the page.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Text sharpens in as it scrolls into view
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.appear').forEach((el) => seen.observe(el));

  // 2. Marquees: loop length and speed from the measured text; paused off screen
  const rows = document.querySelectorAll('.marquee');
  const fit = () => rows.forEach((m) => {
    const t = m.querySelector('.track'), one = t.firstElementChild.getBoundingClientRect().width;
    t.style.setProperty('--shift', one + 'px');
    t.style.setProperty('--dur', (one / Number(m.dataset.speed || 90)).toFixed(2) + 's');
  });
  fit();
  if (document.fonts) document.fonts.ready.then(fit);
  addEventListener('resize', fit);
  const onScreen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('paused', !e.isIntersecting)));
  rows.forEach((m) => onScreen.observe(m));

  // 3. Silent looping films load and play only while on screen
  const loops = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) {
      if (!v.src) v.src = v.dataset.src;
      if (!still) v.play().catch(() => {});
    } else v.pause();
  }), { rootMargin: '200px 0px' });
  document.querySelectorAll('video[data-loop]').forEach((v) => loops.observe(v));

  // 4. Copy the install command
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const label = b.querySelector('.label'), was = label.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); label.textContent = b.dataset.done; }
    catch { label.textContent = 'select the line below'; }
    setTimeout(() => { label.textContent = was; }, 1800);
  }));

  // 5. Footer shapes fall in, bounce and settle; drag one and it drops again where you let go
  const stage = document.querySelector('[data-physics]');
  if (!stage) return;
  const narrow = matchMedia('(max-width: 700px)').matches;
  const bodies = [...stage.querySelectorAll('.shape')].map((el, i) => {
    const [mx, mu, ma] = el.dataset.m.split(',').map(Number);
    return narrow ? { el, i, rx: mx, up: mu, ra: ma } : { el, i, rx: +el.dataset.x, up: +el.dataset.up, ra: +el.dataset.a };
  }).map((b) => ({
    ...b,
    x: 0, y: 0, a: 0, vy: 0, va: 0, held: false, done: false,
  }));
  const W = () => stage.clientWidth;
  const place = (b) => { b.el.style.transform = `translate(${b.x}px, ${-b.y}px) rotate(${b.a}deg)`; };
  const atRest = (b) => {
    b.x = b.rx * W() - b.el.offsetWidth / 2; b.y = b.up; b.a = b.ra; b.vy = 0; b.done = true; place(b);
  };
  const drop = (b, delay) => {
    b.x = b.rx * W() - b.el.offsetWidth / 2; b.y = 420 + delay * 90; b.vy = 0;
    b.a = b.ra + (b.i % 2 ? 40 : -40); b.done = false;
  };
  if (still) { bodies.forEach(atRest); addEventListener('resize', () => bodies.forEach(atRest)); return; }
  bodies.forEach((b) => { drop(b, b.i); place(b); });

  let last = 0, running = false;
  const G = 2600, BOUNCE = 0.38;
  const tick = (t) => {
    const dt = Math.min(0.033, (t - (last || t)) / 1000); last = t;
    let moving = false;
    for (const b of bodies) {
      if (b.held || b.done) continue;
      moving = true;
      b.vy -= G * dt; b.y += b.vy * dt;
      b.a += (b.ra - b.a) * Math.min(1, dt * 6);
      if (b.y <= b.up) {
        b.y = b.up;
        if (Math.abs(b.vy) < 90) { b.vy = 0; b.a = b.ra; b.done = true; } else b.vy = -b.vy * BOUNCE;
      }
      place(b);
    }
    if (moving) requestAnimationFrame(tick); else { running = false; last = 0; }
  };
  const run = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { run(); o.disconnect(); } }, { threshold: 0.35 }).observe(stage);
  addEventListener('resize', () => bodies.forEach((b) => { if (b.done) atRest(b); }));

  // dragging
  bodies.forEach((b) => b.el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); b.el.setPointerCapture(e.pointerId); b.held = true;
    const box = stage.getBoundingClientRect(), dx = e.clientX - box.left - b.x;
    const move = (m) => {
      b.x = Math.max(0, Math.min(W() - b.el.offsetWidth, m.clientX - box.left - dx));
      b.y = Math.max(b.up, box.bottom - m.clientY - b.el.offsetHeight / 2);
      b.a = b.ra + Math.max(-30, Math.min(30, m.movementX * 2)); place(b);
    };
    const up = () => {
      b.el.removeEventListener('pointermove', move); b.held = false;
      b.rx = (b.x + b.el.offsetWidth / 2) / W(); b.up = 0; b.vy = 0; b.done = false; run();
    };
    b.el.addEventListener('pointermove', move);
    b.el.addEventListener('pointerup', up, { once: true });
  }));
})();
