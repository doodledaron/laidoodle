// laidoodle config. Events, sign-ups and settings live in your Google Sheet (see README.md).

window.LAIDOODLE = {
  // Your Apps Script web-app URL (Deploy → Manage deployments → Web app URL, ends in /exec).
  // While this is empty the site shows the sample jams below and sign-ups are NOT saved.
  // prod (https://laidoodle.my/) uses apiUrl.
  // UAT (https://laidoodle.my/uat/, built from the uat branch) uses uatApiUrl instead: point it at a COPY of your
  // sheet so test sign-ups never land in the real one. Empty = UAT shows sample jams and saves nothing.
  uatApiUrl: '',

  apiUrl: 'https://script.google.com/macros/s/AKfycbzu8hKQmmFOYPWd5bSI0vTuIKkAdCfVfolW63p57DgNaPTthDw_V73R5tNPegy6-u2j/exec',

  // Sample data, used only while apiUrl is empty. Same shape as what the sheet returns.
  sample: {
    settings: {
      hostInstagram: '@doodledaron',
      bankText: 'or bank transfer: account details',
      paymentQr: '',
      hostWhatsapp: 'https://wa.me/60123456789', // sample only
    },
    events: [
      { id: 'jam-05', shortTitle: 'Doodle Jam #05', title: 'autumn leaves & lemon tea', date: '2026-11-14', dayLabel: 'Sat', timeShort: '2pm', timeRange: '2–5pm', venueShort: 'café TBD', venue: 'café name, street', mapUrl: '', fee: 10, feeIncludes: '1 drink', capacity: 8, spotsLeft: 4, photos: [], cafePhotos: [], extraQuestions: [], doodlers: 4, thumbnail: '', costRemark: '', mapPoint: [3.130, 101.671], area: 'Bangsar' },
      { id: 'jam-06', format: 'vision-board', shortTitle: 'Dear Future Me', title: 'Vision-board jam #1: Dear Future Me', date: '2026-12-12', dayLabel: 'Sat', timeShort: '2pm', timeRange: '2pm–5pm', venueShort: 'Event Space', venue: 'Goodnosh PJ @ The Third Place', mapUrl: '', fee: 49, earlyFee: 45, earlyUntil: '2026-12-06', feeIncludes: 'art materials + kombucha', capacity: 12, spotsLeft: 12, photos: [], cafePhotos: [], extraQuestions: [], doodlers: 0, thumbnail: '', costRemark: '' },
      { id: 'winter-zine', shortTitle: 'Winter zine jam', title: 'winter zine jam', date: '2026-12-06', dayLabel: 'Sun', timeShort: '3pm', timeRange: '3–6pm', venueShort: 'café TBD', venue: 'café TBD', mapUrl: '', fee: 0, capacity: 8, spotsLeft: 8, photos: [], cafePhotos: [], extraQuestions: [], doodlers: 0, thumbnail: '', costRemark: '' },
      { id: 'jam-04', shortTitle: '#04 picnic edition', title: 'picnic edition', date: '2025-10-12', dayLabel: 'Sun', timeShort: '2pm', timeRange: '2–5pm', venueShort: 'park', venue: 'park', mapUrl: '', fee: 0, capacity: 10, spotsLeft: 1, photos: [], cafePhotos: [], extraQuestions: [], doodlers: 9, thumbnail: '', costRemark: '', mapPoint: [3.107, 101.607], area: 'Petaling Jaya (PJ)' },
      { id: 'jam-03', shortTitle: '#03 rainy café', title: 'rainy café', date: '2025-09-21', dayLabel: 'Sun', timeShort: '2pm', timeRange: '2–5pm', venueShort: 'café', venue: 'café', mapUrl: '', fee: 0, capacity: 8, spotsLeft: 2, photos: [], cafePhotos: [], extraQuestions: [], doodlers: 6, thumbnail: '', costRemark: '', mapPoint: [3.146, 101.711], area: 'Bukit Bintang' },
    ],
  },
};

// Small helpers shared by every page.
// The site's root, worked out from where this file lives, so links work from any folder.
const LD_ROOT = new URL('./', document.currentScript.src).href;

// UAT = the test copy of the site, served from https://laidoodle.my/uat/ (see .github/workflows/deploy.yml)
const LD_UAT = /\/uat\/$/.test(new URL(LD_ROOT).pathname);
if (LD_UAT) {
  window.LAIDOODLE.apiUrl = window.LAIDOODLE.uatApiUrl;
  document.head.insertAdjacentHTML('beforeend', '<meta name="robots" content="noindex">');
  document.addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('afterbegin',
    `<div class="uat-ribbon">UAT · test site${window.LAIDOODLE.apiUrl ? ' · test sheet' : ' · sample data, nothing is saved'}</div>`));
}

window.LD = {
  // Every internal link goes through here: /, /jam/?id=…, /join/?id=… (relative to the site root, so any address works)
  url: {
    home: () => LD_ROOT,
    jam: id => `${LD_ROOT}jam/?id=${encodeURIComponent(id)}`,
    join: id => `${LD_ROOT}join/?id=${encodeURIComponent(id)}`,
  },

  // True when the visitor arrived here from that page of this site (so "back" can return to the same spot).
  cameFrom(url) {
    try {
      const r = new URL(document.referrer), u = new URL(url);
      const path = p => p.replace(/index\.html$/, '');
      return r.origin === u.origin && path(r.pathname) === path(u.pathname) && (!u.search || r.search === u.search);
    } catch (err) { return false; }
  },

  months: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],

  esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  isPast(e) {
    return !!e.date && e.date < LD.today();
  },

  // → { settings, events, upcoming, past }. Rejects if the sheet can't be reached.
  async load() {
    const cfg = window.LAIDOODLE;
    let data = cfg.sample;
    if (cfg.apiUrl) {
      const res = await fetch(cfg.apiUrl);
      if (!res.ok) throw new Error(`events: ${res.status}`);
      data = await res.json();
    }
    const events = data.events.filter(e => e.date).sort((a, b) => a.date.localeCompare(b.date));
    return {
      settings: data.settings,
      events,
      upcoming: events.filter(e => !LD.isPast(e)),
      past: events.filter(e => LD.isPast(e)).reverse(),
    };
  },

  // Sends a sign-up to the sheet. text/plain keeps it a "simple" request, which Apps Script accepts.
  async submit(payload) {
    const cfg = window.LAIDOODLE;
    if (!cfg.apiUrl) return { ok: true, sample: true };
    const res = await fetch(cfg.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error(`signup: ${res.status}`);
    return res.json();
  },

  loadError() {
    return `couldn't load the jams right now, try refreshing (or DM ${LD.esc(window.LAIDOODLE.sample.settings.hostInstagram)})`;
  },

  // Today in Malaysia (YYYY-MM-DD), so early-bird prices switch at the same moment for everyone.
  todayMY() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  },

  // → { now, early, full, until }. `early` is true while the early-bird price applies
  // (Events: early_fee + early_until; early_until is the LAST early-bird day).
  price(e) {
    const early = e.earlyFee > 0 && !!e.earlyUntil && LD.todayMY() <= e.earlyUntil;
    return { now: early ? e.earlyFee : e.fee, early, full: e.fee, until: e.earlyUntil };
  },

  // Full jam → where "join the waitlist" goes: a WhatsApp chat with the host, message already typed
  // (Settings → host_whatsapp), or the host's Instagram when there's no WhatsApp.
  waitlistUrl(e, settings) {
    const p = LD.parts(e);
    const msg = `hi! ${e.shortTitle} (${String(e.dayLabel).toLowerCase()} ${p.dayNum} ${p.mon.toLowerCase()}) is full, can i join the waitlist? ✎ my IG: @`;
    if (settings && settings.hostWhatsapp) return `${settings.hostWhatsapp}?text=${encodeURIComponent(msg)}`;
    const ig = String((settings && settings.hostInstagram) || window.LAIDOODLE.sample.settings.hostInstagram).replace(/^@/, '');
    return `https://instagram.com/${encodeURIComponent(ig)}`;
  },

  // This jam's page content from formats.js (falls back to the normal doodle jam).
  format(e) {
    const all = window.LD_FORMATS || {};
    return all[String(e.format || '').trim().toLowerCase()] || all.doodle;
  },

  parts(e) {
    const [y, m, d] = e.date.split('-').map(Number);
    const mon = LD.months[m - 1];
    const monTitle = mon[0] + mon.slice(1).toLowerCase();
    return { y, mon, monTitle, day: String(d).padStart(2, '0'), dayNum: d };
  },

  spotsText(e) {
    return e.spotsLeft === e.capacity ? `${e.capacity}/${e.capacity} open` : `${e.spotsLeft}/${e.capacity} spots left`;
  },

  photoStyle(url) {
    return url ? ` style="background-image:url('${LD.esc(url)}')"` : '';
  },

  // The hand-drawn loading bar. Text gets animated dots after it, so pass it without "…".
  loader(text) {
    return `<div class="loader" role="status" aria-live="polite">
      <div class="loader__text">${LD.esc(text)}</div>
      <div class="loader__bar" aria-hidden="true"><div class="loader__fill"></div></div>
    </div>`;
  },

  message(el, title, text) {
    el.innerHTML = `<div class="done"><h1 class="h-step">${title}</h1><p>${text}</p><a class="pill pill--ink" href="${LD.url.home()}" style="padding:10px 22px;font-size:18px;margin-top:10px">back to laidoodle</a></div>`;
  },
};
