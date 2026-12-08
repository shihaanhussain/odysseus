// All the page's behaviour, in one small script inlined at the end of the page.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. The fan deck: chips on springs around one rivet. It opens on load, fans when dragged,
  //    and a picked chip slides out along its own length.
  const deck = document.querySelector('[data-deck]');
  const player = document.getElementById('player');
  if (deck) {
    const cover = deck.querySelector('.cover');
    const chips = [...deck.querySelectorAll('button.chip')];
    const base = chips.map((c) => parseFloat(c.style.getPropertyValue('--fa')));
    const S = chips.map((c, i) => ({ c, a: -3, v: 0, p: 0, pv: 0, t: base[i], pt: 0, wait: i * 14 }));
    const coverS = { c: cover, a: -3, v: 0, p: 0, pv: 0, t: -3, pt: 0, wait: 0 };
    let spread = 1, sel = chips.findIndex((c) => c.getAttribute('aria-selected') === 'true'), hover = -1;
    const H = () => chips[0].offsetHeight;
    const aim = () => {
      S.forEach((s, i) => {
        s.t = -3 + (base[i] + 3) * spread;
        s.pt = i === sel ? 0.16 : i === hover ? 0.05 : 0;
      });
    };
    const draw = (s) => { s.c.style.transform = `rotate(${s.a}deg) translateY(${-s.p * H()}px)`; };
    let running = false, last = 0, born = 0;
    const tick = (t) => {
      if (!born) born = t;
      const dt = Math.min(0.032, (t - (last || t)) / 1000); last = t;
      let moving = false;
      for (const s of S) {
        if (t - born < s.wait) { moving = true; continue; }
        s.v += (170 * (s.t - s.a) - 15 * s.v) * dt; s.a += s.v * dt;
        s.pv += (320 * (s.pt - s.p) - 26 * s.pv) * dt; s.p += s.pv * dt;
        if (Math.abs(s.t - s.a) > 0.02 || Math.abs(s.v) > 0.02 || Math.abs(s.pt - s.p) > 0.0005 || Math.abs(s.pv) > 0.001) moving = true;
        else { s.a = s.t; s.p = s.pt; s.v = s.pv = 0; }
        draw(s);
      }
      if (moving) requestAnimationFrame(tick); else { running = false; last = 0; }
    };
    const run = () => { if (still) { S.forEach((s) => { s.a = s.t; s.p = s.pt; draw(s); }); return; } if (!running) { running = true; requestAnimationFrame(tick); } };
    draw(coverS);
    aim();
    if (still) run();
    else {
      S.forEach(draw);
      // open the deck once it is on screen
      if (deck.getBoundingClientRect().top < innerHeight) run();
      else new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { run(); o.disconnect(); } }, { threshold: 0.2 }).observe(deck);
    }

    // the readout beside the deck follows the pulled chip
    const R = (k) => document.querySelector(`[data-r="${k}"]`);
    const pic = document.querySelector('.r-pic');
    const pull = (i, focus) => {
      if (i < 0 || i >= chips.length) return;
      chips[sel]?.setAttribute('aria-selected', 'false'); chips[sel] && (chips[sel].tabIndex = -1);
      sel = i; const c = chips[i];
      c.setAttribute('aria-selected', 'true'); c.tabIndex = 0;
      if (focus) c.focus({ preventScroll: true });
      const d = c.dataset;
      R('code').textContent = d.code; R('section').textContent = d.section; R('name').textContent = d.name; R('look').textContent = d.look;
      R('link').href = `styles/${d.slug}/`;
      pic.src = `img/${d.slug}.jpg`;
      const play = R('play'); play.dataset.film = d.film; play.hidden = !d.film;
      aim(); run();
    };
    chips.forEach((c, i) => {
      c.addEventListener('click', () => { if (!dragged) pull(i, false); });
      c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = i; aim(); run(); } });
      c.addEventListener('pointerleave', () => { if (hover === i) { hover = -1; aim(); run(); } });
    });
    deck.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (step) { e.preventDefault(); pull(Math.max(0, Math.min(chips.length - 1, sel + step)), true); }
      else if (e.key === 'Home') { e.preventDefault(); pull(0, true); }
      else if (e.key === 'End') { e.preventDefault(); pull(chips.length - 1, true); }
    });

    // dragging sideways fans the deck wider or closes it; it stays where you leave it
    let dragged = false;
    deck.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.cover')) return;
      const x0 = e.clientX, y0 = e.clientY, s0 = spread; dragged = false;
      const move = (m) => {
        const dx = m.clientX - x0, dy = y0 - m.clientY;
        if (!dragged && Math.hypot(dx, dy) < 6) return;
        if (!dragged) { dragged = true; deck.setPointerCapture(e.pointerId); deck.classList.add('dragging'); }
        spread = Math.max(0.3, Math.min(1.1, s0 + (dx + dy) / 500)); aim(); run();
      };
      const up = () => {
        deck.removeEventListener('pointermove', move); deck.classList.remove('dragging');
        setTimeout(() => { dragged = false; }, 0);
      };
      deck.addEventListener('pointermove', move);
      deck.addEventListener('pointerup', up, { once: true });
      deck.addEventListener('pointercancel', up, { once: true });
    });

    // "Play its film" takes the pulled chip's film to the player below
    R('play').addEventListener('click', () => {
      const b = document.querySelector(`.reel-chip[data-file="${R('play').dataset.film}"]`);
      if (b) { b.click(); document.getElementById('films').scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); }
    });
  }

  // 2. The film reel: pick a chip and it plays in the black stage, with sound
  const reel = [...document.querySelectorAll('.reel-chip')];
  const N = (k) => document.querySelector(`[data-now="${k}"]`);
  reel.forEach((b) => b.addEventListener('click', () => {
    reel.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const d = b.dataset;
    player.poster = `films/${d.file}.jpg`; player.src = `films/${d.file}.mp4`;
    player.play().catch(() => {});
    N('code').textContent = d.code; N('title').textContent = d.title; N('name').textContent = d.name;
    const link = N('link');
    if (d.slug) { link.href = `styles/${d.slug}/`; link.textContent = `The ${d.name} style`; }
    else { link.href = 'gallery/#films'; link.textContent = 'Every film with its style'; }
  }));

  // 3. Copy the install command
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const label = b.querySelector('.label'), was = label.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); label.textContent = b.dataset.done; }
    catch { label.textContent = 'Select the line'; }
    setTimeout(() => { label.textContent = was; }, 1800);
  }));
})();
