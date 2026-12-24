/* The gallery card on the home page.
   1. A stick man walks in from the left as you scroll to the card, waves, and walks back out as you scroll on.
      His steps follow how far he has moved, so his feet never slide.
   2. Pressing play: paper covers the page, he runs off along a line, and the gallery opens in the same tab on the same paper.
   Without this script, or when less movement is asked for, he simply stands there and play is a normal link. */
(() => {
  const card = document.getElementById('gallery'), man = card?.querySelector('.play__man'), says = card?.querySelector('.play__says');
  if (!man || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  /* ---------- the drawing: a 275 x 300 box, like assets/doodles/figure-hello.png. Hip at 140, feet at 263 ---------- */
  const BLUE = '#1F35B3', PINK = '#E4566A', TAU = Math.PI * 2, STRIDE = 128;      // STRIDE: how far two steps take him, in the same units
  const pen = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const line = (r, color, w, p) => `<path fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${p.map(([x, y]) => `${(x + (r() - .5) * 3).toFixed(1)} ${(y + (r() - .5) * 3).toFixed(1)}`).join('L')}"/>`;
  const limb = (x, y, a, l, b, m) => { const k = [x + l * Math.sin(a), y + l * Math.cos(a)]; return [[x, y], k, [k[0] + m * Math.sin(a + b), k[1] + m * Math.cos(a + b)]]; };
  /** step: how far through two steps (radians), or null when he stands and waves. He faces right */
  function draw(seed, step) {
    const r = pen(seed * 911 + 5), walk = step !== null, s = Math.sin(step || 0), c = Math.cos(step || 0), up = walk ? -5 * Math.abs(c) : 0;
    const head = Array.from({ length: 15 }, (_, i) => { const a = .5 + i / 14 * 6.1; return [138 + 30 * Math.cos(a), 73 + 26 * Math.sin(a)]; });
    const leg = (q, bend) => limb(139, 195, q * .56, 35, -Math.max(0, bend) * .95, 34);
    const legs = walk ? [leg(s, c), leg(-s, -c)] : [[[139, 195], [107, 262]], [[139, 195], [178, 260]]];
    const arms = walk ? [limb(142, 138, -s * .65, 32, .55, 32), limb(142, 138, s * .65, 32, .55, 32)] : [[[142, 140], [87, 173]], [[142, 140], [168, 116], seed % 2 ? [190, 92] : [181, 86]]];
    const hi = walk ? '' : line(r, PINK, 14, [[207, 66], [228, 48]]) + line(r, PINK, 14, [[216, 95], [243, 94]]);
    return `<g transform="translate(0 ${up.toFixed(1)})">${[head, [[142, 103], [141, 140], [139, 195]], ...arms, ...legs].map(p => line(r, BLUE, 17, p)).join('')}${hi}</g>`;
  }

  /* ---------- 1 walking in and out ---------- */
  man.innerHTML = '<svg viewBox="0 0 275 300" aria-hidden="true"></svg>';
  const svg = man.firstChild, now = () => performance.now(), within = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  let x = null, last = 0, ticking = 0, faces = 1, seen = '', said = null, leaving = false;      // x: 0 is his spot, minus is towards the left edge
  const size = () => man.offsetWidth / 275, away = () => -(man.offsetLeft + man.offsetWidth * .9);
  function goal() {                                          // where he should be for this scroll position
    const b = man.getBoundingClientRect(), y = (b.top + b.height / 2) / innerHeight;
    return away() * (1 - Math.min(1 - within(y, .68, 1), within(y, 0, .24)));
  }
  function tick(t) {
    ticking = 0; if (leaving) return;
    const to = goal(), dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (x === null) x = away();
    const gap = to - x, most = Math.max(190, Math.abs(gap) * 5) * dt, go = Math.max(-most, Math.min(most, gap)); x += go;      // a quick flick makes him hurry, never jump
    const home = Math.abs(x) < 1.5, walking = !home && Math.abs(x - away()) > 1;
    if (Math.abs(go) > .2) faces = Math.sign(go);
    if (home) faces = 1;
    const seed = Math.floor(t / 190) % 6 + 1, step = home ? null : x / size() / STRIDE * TAU * faces, key = home ? 'stand' + seed : (step * 20 | 0) + '|' + faces + seed;
    if (key !== seen) { seen = key; svg.innerHTML = draw(seed, step === null ? null : step); }
    svg.style.transform = `translateX(${x.toFixed(1)}px)${faces < 0 ? ' scaleX(-1)' : ''}`;
    if (home !== said) { said = home; says.getAnimations().forEach(a => a.cancel()); says.style.visibility = home ? '' : 'hidden'; if (home) says.animate([{ scale: .5 }, { scale: 1.1 }, { scale: 1 }], { duration: 240, easing: 'steps(4)' }); }
    if (near) ticking = requestAnimationFrame(tick);
  }
  let near = false; const wake = () => { if (near && !ticking && !leaving) { last = now(); ticking = requestAnimationFrame(tick); } };
  says.style.visibility = 'hidden'; svg.style.transform = `translateX(${away()}px)`;
  new IntersectionObserver(([e]) => { near = e.isIntersecting; wake(); }, { rootMargin: '80px' }).observe(card);

  /* ---------- 2 off to the gallery ---------- */
  const RUN = 850;                                           // milliseconds from the tap until the gallery starts to load
  function leave(url) {
    leaving = true; const b = man.getBoundingClientRect(), k = b.width / 275, W = innerWidth, floor = Math.min(innerHeight - 24, Math.max(b.height + 24, b.top + 264 * k)), from = Math.max(-60, b.left + (x || 0));
    const page = document.createElement('div'); page.className = 'play-leave'; page.innerHTML = '<svg aria-hidden="true"><g></g><g></g></svg>'; document.body.append(page);
    const [ground, him] = page.firstChild.children, start = now(), r = pen(7), wob = Array.from({ length: 40 }, () => (r() - .5) * 2.4);
    says.style.visibility = 'hidden'; svg.style.visibility = 'hidden';
    (function run(t) {
      if (!page.isConnected) return; const p = Math.min(1, Math.max(0, (t - start) / RUN)), go = p * p * (1.6 - .6 * p), at = from + (W + 40 - from) * go, end = Math.min(W + 12, at + 150 * k + W * .5 * p);
      him.setAttribute('transform', `translate(${at.toFixed(1)} ${(floor - 264 * k).toFixed(1)}) scale(${k.toFixed(4)})`); him.innerHTML = draw(Math.floor(t / 190) % 6 + 1, (at - from) / k / (STRIDE * 1.5) * TAU);
      ground.innerHTML = `<path fill="none" stroke="${BLUE}" stroke-width="4" stroke-linecap="round" d="M${wob.map((v, i) => `${(-12 + (end + 12) * i / 39).toFixed(1)} ${(floor + 4 + v).toFixed(1)}`).join('L')}"/>`;
      if (p < 1) requestAnimationFrame(run);
    })(start);
    setTimeout(() => { location.href = url; }, RUN);
  }
  for (const a of card.querySelectorAll('a')) a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;      // they asked for a new tab: let them
    e.preventDefault(); if (!leaving) leave(a.href);
  });
  addEventListener('pageshow', e => { if (!e.persisted) return; document.querySelector('.play-leave')?.remove(); svg.style.visibility = ''; leaving = false; said = null; ticking = 0; wake(); });      // the back button
})();
