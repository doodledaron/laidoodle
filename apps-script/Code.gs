/**
 * laidoodle backend: paste this into your Google Sheet (Extensions → Apps Script).
 *
 * Tabs:
 *   Events   – one row per jam. Put Y in "isHidden? (Y/N)" to take one off the site.
 *   Signups  – filled in automatically. Add your own columns freely; put Y in "isCancelled? (Y/N)" to free up a spot.
 *   Settings – host_instagram, bank_text, payment_qr, receipt_folder (where receipts are saved).
 *   Feedback – filled automatically once a day from each jam's feedback_sheet (Events tab).
 *
 * Reminder emails: setup() also starts a daily timer (~10am) that runs sendReminders().
 * Feedback: setup() also starts a daily timer (~11am) that runs syncFeedback().
 * Social stats: Stats.gs (a second file in this project) fills the Posts tab; see the top of that file.
 *
 * First time: run setup() once, then Deploy → New deployment → Web app
 *   (Execute as: Me, Who has access: Anyone) and put the URL into data.js → apiUrl.
 * After editing THIS file: Deploy → Manage deployments → edit → Version: New version.
 * Editing the sheet itself never needs a redeploy.
 */

const HIDDEN_COL = 'isHidden? (Y/N)';
const CANCELLED_COL = 'isCancelled? (Y/N)';
const SITE_URL = 'https://laidoodle.my/';

const EVENT_HEADERS = [
  'id', HIDDEN_COL, 'short_title', 'title', 'date', 'start_time', 'end_time',
  'venue_short', 'venue', 'map_url', 'fee', 'fee_includes', 'capacity',
  'photos', 'cafe_photos', 'extra_questions', 'doodlers', 'thumbnail', 'cost_remark', 'map_area',
  'format',      // which kind of jam (formats.js on the site): empty = doodle jam, or e.g. vision-board
  'early_fee',   // early-bird price in RM (optional); `fee` is the normal price
  'early_until', // last day of the early-bird price, e.g. 2026-12-06
  'friend_fee',  // price each in RM for people who come with friend(s), any day (optional)
  // for your own tracking (the site ignores these):
  'announced_at',   // when you posted the jam, so the dashboard can measure time to fill
  'cost_total',     // what the jam cost you in RM (venue, drinks, snacks, materials)
  'feedback_sheet', // link to this jam's feedback form responses sheet; syncFeedback copies it into Feedback
];

// People who joined the waitlist of a full jam. The site never reads this tab back except to count it.
const WAITLIST_HEADERS = [
  'timestamp', 'event_id', 'event', 'position', 'name', 'instagram', 'phone', 'email', 'doodly',
  'joined_before', 'source', 'notes', 'extra_answers', 'agree_safe', 'agree_photos', 'agree_marketing',
  'contacted', // you fill in: when you told them a spot opened (and whether they took it)
];

const SIGNUP_HEADERS = [
  'timestamp', 'event_id', 'event', 'name', 'instagram', 'phone', 'doodly',
  'paid', 'receipt', 'notes', 'extra_answers',
  'agree_safe', 'agree_fee', 'agree_photos', CANCELLED_COL, 'email', 'agree_marketing', 'joined_before',
  'source',   // "how did u find laidoodle?" on the form
  'amount',   // RM charged at sign-up (early-bird, with-friends or normal price)
  'friend_code',    // their personal friend link: SITE_URL/join/?id=<jam>&with=<friend_code>
  'joined_through', // whose friend link they signed up with, e.g. "Sam (sam-x7k2p)"
  'friends_joined', // how many people signed up with their link (kept up to date by the script)
  'attended', // you fill in Y/N after the jam
];

const SETTINGS_ROWS = [
  ['host_instagram', '@doodledaron'],
  ['bank_text', 'or bank transfer: account details'],
  ['payment_qr', ''],
  ['receipt_folder', 'https://drive.google.com/drive/folders/1mKrXlb5sxRFExk9kNA22RzQjDfi9W45D'],
  ['notify_email', ''], // filled with your own email by setup(); "off" turns sign-up emails off
  ['host_whatsapp', '011 39214061'], // your WhatsApp, in the confirmation email ("ask me anything"); "off" hides it
  ['reminder_days', '3,1'], // reminder emails this many days before a jam; "off" stops them
];

// Areas for the "where we've explored" map (Events → map_area dropdown). Approximate on purpose.
// You can also type "lat, lng" (e.g. 3.1478, 101.7133) for a spot that isn't listed.
const MAP_AREAS = [
  ['KL city centre', 3.149, 101.696], ['KLCC', 3.158, 101.712], ['Bukit Bintang', 3.146, 101.711], ['Chow Kit', 3.164, 101.698],
  ['Brickfields', 3.131, 101.686], ['Bangsar', 3.130, 101.671], ['Mid Valley', 3.118, 101.677], ['Taman Desa', 3.103, 101.684],
  ['Old Klang Road', 3.098, 101.672], ['Kuchai Lama', 3.090, 101.688], ['Sri Petaling', 3.068, 101.690], ['Bukit Jalil', 3.058, 101.687],
  ['Cheras', 3.090, 101.745], ['Ampang', 3.150, 101.762], ['Setapak', 3.196, 101.718], ['Wangsa Maju', 3.205, 101.737],
  ['Kepong', 3.214, 101.636], ['Mont Kiara', 3.170, 101.651], ['Sri Hartamas', 3.162, 101.650], ['TTDI', 3.138, 101.629],
  ['Bandar Utama', 3.147, 101.616], ['Damansara Utama (SS21)', 3.135, 101.622], ['Petaling Jaya (PJ)', 3.107, 101.607],
  ['SS2', 3.118, 101.621], ['Section 17', 3.124, 101.633], ['Kelana Jaya', 3.098, 101.597], ['Sunway', 3.068, 101.605],
  ['Subang Jaya', 3.050, 101.585], ['USJ', 3.040, 101.582], ['Puchong', 3.025, 101.618], ['Seri Kembangan', 3.022, 101.708],
  ['Shah Alam', 3.073, 101.518], ['Klang', 3.044, 101.446], ['Cyberjaya', 2.922, 101.651], ['Putrajaya', 2.926, 101.696],
  ['Kajang', 2.993, 101.787],
];

// Used when the Settings tab has no receipt_folder row.
const DEFAULT_RECEIPT_FOLDER_ID = '1mKrXlb5sxRFExk9kNA22RzQjDfi9W45D';
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

// ---------- one-time setup ----------

function setup() {
  const ss = SpreadsheetApp.getActive();

  const events = ensureSheet_(ss, 'Events', EVENT_HEADERS);
  upgradeHeaders_(events, EVENT_HEADERS, { how_it_works_photo: 'cafe_photos', status: HIDDEN_COL });
  if (events.getLastRow() === 1) {
    [
      ['jam-05', '', 'Doodle Jam #05', 'autumn leaves & lemon tea', '2026-11-14', '2pm', '5pm', 'café TBD', 'café name, street', '', 10, '1 drink', 8, '', '', '', ''],
      ['winter-zine', '', 'Winter zine jam', 'winter zine jam', '2026-12-06', '3pm', '6pm', 'café TBD', 'café TBD', '', 0, '', 8, '', '', '', ''],
      ['jam-04', '', '#04 picnic edition', 'picnic edition', '2025-10-12', '2pm', '5pm', 'park', 'park', '', 0, '', 10, '', '', '', 9],
      ['jam-03', '', '#03 rainy café', 'rainy café', '2025-09-21', '2pm', '5pm', 'café', 'café', '', 0, '', 8, '', '', '', 6],
    ].forEach(v => {
      const o = {};
      EVENT_HEADERS.forEach((k, n) => { o[key_(k)] = v[n] === undefined ? '' : v[n]; });
      o.is_hidden = 'N';
      appendByHeader_(events, o); // by column name, so it works whatever order the columns are in
    });
  }
  events.getRange('E:E').setNumberFormat('yyyy-mm-dd');
  yesNoColumn_(events, 'is_hidden');
  areaColumn_(events);

  const signups = ensureSheet_(ss, 'Signups', SIGNUP_HEADERS);
  upgradeHeaders_(signups, SIGNUP_HEADERS, { status: CANCELLED_COL });
  yesNoColumn_(signups, 'is_cancelled');
  yesNoColumn_(signups, 'attended');
  sourceColumn_(signups);
  signups.getRange('F:F').setNumberFormat('@'); // keep "+60…" phone numbers as text

  const settings = ensureSheet_(ss, 'Settings', ['key', 'value']);
  const current = settings.getDataRange().getValues();
  const keys = current.map(r => String(r[0]).trim());
  SETTINGS_ROWS.forEach(r => {
    const value = r[0] === 'notify_email' ? Session.getEffectiveUser().getEmail() : r[1];
    const i = keys.indexOf(r[0]);
    if (i === -1 && r[0] === 'reminder_days') {                                        // as text, so "3,1" doesn't turn into 31
      settings.appendRow([r[0], '']);
      settings.getRange(settings.getLastRow(), 2).setNumberFormat('@').setValue(value);
    } else if (i === -1) settings.appendRow([r[0], value]);                            // add missing rows
    else if (r[0] === 'host_whatsapp' && !String(current[i][1]).trim()) settings.getRange(i + 1, 2).setValue(value); // fill an empty one
  });

  upgradeHeaders_(signups, reminderColumns_(ss), {}); // reminded_3d, reminded_1d: when each reminder went out
  installReminders_(ss);

  ensureSheet_(ss, 'Feedback', FEEDBACK_HEADERS);
  installFeedbackSync_(ss);

  setupPosts_(ss);       // Stats.gs: Posts tab columns and dropdowns
  installStatsTimer_();  // Stats.gs: weekly timer that keeps Instagram/Threads tokens fresh

  receiptFolder_(ss); // fails here (not at sign-up time) if the folder can't be reached
  const done = 'laidoodle is set up ✎ Reminder emails go out every day around 10am; feedback is copied in around 11am.\n' +
    'First time? Deploy → New deployment → Web app. Edited the code? Deploy → Manage deployments → New version.';
  console.log(done);
  try { SpreadsheetApp.getUi().alert(done); } catch (err) { /* no pop-up when the sheet isn't open in a tab; the log above says it instead */ }
}

function ensureSheet_(ss, name, headers) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Brings an older sheet's header row up to date: renames old columns and adds missing ones at the end.
// A renamed "status" column also has its old words turned into Y/N (hidden / cancelled → Y).
// Your data rows stay where they are.
function upgradeHeaders_(sheet, headers, renames) {
  const width = sheet.getLastColumn();
  const row = sheet.getRange(1, 1, 1, width).getValues()[0].map(v => String(v).trim());
  const keys = () => row.map(key_);
  Object.keys(renames).forEach(from => {
    const i = keys().indexOf(from);
    if (i === -1 || keys().indexOf(key_(renames[from])) !== -1) return;
    sheet.getRange(1, i + 1).setValue(renames[from]);
    row[i] = renames[from];
    if (from === 'status' && sheet.getLastRow() > 1) {
      const cells = sheet.getRange(2, i + 1, sheet.getLastRow() - 1, 1);
      cells.setValues(cells.getValues().map(r => [isYes_(r[0]) ? 'Y' : 'N']));
    }
  });
  headers.filter(h => keys().indexOf(key_(h)) === -1).forEach(h => {
    row.push(h);
    sheet.getRange(1, row.length).setValue(h).setFontWeight('bold');
  });
}

// A Y/N dropdown on that column, so it's obvious what to type.
function yesNoColumn_(sheet, key) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_);
  const col = headers.indexOf(key) + 1;
  if (!col || sheet.getMaxRows() < 2) return;
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(['Y', 'N'], true).setAllowInvalid(true)
    .setHelpText('Y = yes, N or empty = no').build();
  sheet.getRange(2, col, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
}

// Signups → source: the same choices as the sign-up form, plus "Personal invite" for people you add by hand.
// The form saves "Other: …" with their own words, so other text is still allowed.
const SOURCE_CHOICES = ['@laidoodle_ IG', '@doodledaron IG', '@laidoodle_ Threads', '@doodledaron Threads', 'A friend', 'Personal invite', 'Other'];
function sourceColumn_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_);
  const col = headers.indexOf('source') + 1;
  if (!col || sheet.getMaxRows() < 2) return;
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(SOURCE_CHOICES, true).setAllowInvalid(true)
    .setHelpText('How they found laidoodle. The sign-up form fills this in; pick one for people you add by hand.').build();
  sheet.getRange(2, col, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
}

// Events → map_area: a dropdown of MAP_AREAS (typing "lat, lng" is still allowed).
function areaColumn_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_);
  const col = headers.indexOf('map_area') + 1;
  if (!col || sheet.getMaxRows() < 2) return;
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(MAP_AREAS.map(a => a[0]), true).setAllowInvalid(true)
    .setHelpText('pick the area for the map, or type "lat, lng"').build();
  sheet.getRange(2, col, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
}

// map_area cell → [lat, lng] for the map, or null. Takes an area name, "lat, lng", or a Google Maps link with @lat,lng.
function mapPoint_(v) {
  const text = String(v || '').trim();
  if (!text) return null;
  const pair = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/) || text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (pair) return [Number(pair[1]), Number(pair[2])];
  const flat = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const names = a => [a[0]].concat(a[0].split(/[()]/)).map(flat).filter(Boolean); // "Petaling Jaya (PJ)" also matches "PJ"
  const hit = MAP_AREAS.find(a => names(a).indexOf(flat(text)) !== -1) || MAP_AREAS.find(a => flat(a[0]).indexOf(flat(text)) === 0);
  return hit ? [hit[1], hit[2]] : null;
}

// Settings → receipt_folder (a Drive folder link or ID), else the default above.
function receiptFolder_(ss) {
  const value = String(settingsMap_(ss).receipt_folder || '').trim();
  const m = value.match(/folders\/([\w-]+)|[?&]id=([\w-]+)/);
  const id = m ? (m[1] || m[2]) : (value || DEFAULT_RECEIPT_FOLDER_ID);
  return DriveApp.getFolderById(id);
}

// "Doodle Jam #05 - Ron - 2026-10-04 15.30.12.png": event + who + when, keeping the file's extension.
function receiptName_(eventName, person, original, when, tz) {
  const clean = s => String(s).replace(/[\\/:*?"<>|\n\r\t]+/g, '-').trim();
  const ext = (String(original).match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0].toLowerCase();
  return [clean(eventName) || 'jam', clean(person) || 'someone', Utilities.formatDate(when, tz, 'yyyy-MM-dd HH.mm.ss')].join(' - ') + ext;
}

// ---------- GET: events for the site (never returns sign-up details) ----------

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'sync') return syncPage_(); // the dashboard's "Sync data" button (Stats.gs)
  if (e && e.parameter && e.parameter.action === 'friend') return json_(friendLink_(e.parameter.event, e.parameter.code)); // someone opened a friend link
  if (e && e.parameter && e.parameter.action === 'checkin') return checkinPage_(e.parameter.event); // the attendance QR code
  const ss = SpreadsheetApp.getActive();
  const counts = signupCounts_(ss);
  const waiting = waitlistCounts_(ss);
  const events = readRows_(ss.getSheetByName('Events'))
    .filter(r => r.id && !isHiddenRow_(r))
    .map(r => Object.assign(toEvent_(r, counts[r.id] || 0, ss.getSpreadsheetTimeZone()), { waitlist: waiting[String(r.id).trim()] || 0 }));
  return json_({ settings: readSettings_(ss), events: events });
}

function toEvent_(r, taken, tz) {
  const date = asDate_(r.date, tz);
  const start = asTime_(r.start_time, tz);
  const end = asTime_(r.end_time, tz);
  const capacity = Number(r.capacity) || 0;
  return {
    id: String(r.id).trim(),
    shortTitle: String(r.short_title),
    title: String(r.title || r.short_title),
    date: date,
    dayLabel: date ? Utilities.formatDate(new Date(date + 'T12:00:00Z'), 'UTC', 'EEE') : '',
    timeShort: start,
    timeRange: end ? start + '–' + end : start,
    venueShort: String(r.venue_short || r.venue),
    venue: String(r.venue),
    mapUrl: String(r.map_url),
    fee: Number(r.fee) || 0,
    earlyFee: Number(r.early_fee) || 0,
    earlyUntil: asDate_(r.early_until, tz),
    friendFee: Number(r.friend_fee) || 0,
    friendLinks: Number(r.friend_fee) > 0, // tells the form this script can hand out friend links
    format: String(r.format || '').trim().toLowerCase(),
    capacity: capacity,
    spotsLeft: Math.max(0, capacity - taken),
    feeIncludes: String(r.fee_includes || '').trim(),
    costRemark: String(r.cost_remark || '').trim(), // free text, e.g. "another RM 10 will be collected at the café"
    photos: photoList_(r.photos),
    cafePhotos: photoList_(r.cafe_photos),
    thumbnail: photoList_(r.thumbnail)[0] || '', // one image link (or a folder: its first image)
    extraQuestions: lines_(r.extra_questions),
    doodlers: r.doodlers === '' ? taken : Number(r.doodlers),
    mapPoint: mapPoint_(r.map_area), // [lat, lng] for the "where we've explored" map, or null
  };
}

// ---------- attendance: a QR code at the jam → this page → attended = Y in Signups ----------
//
// The QR code opens  <web app URL>?action=checkin  (one code works for every jam: it checks people in
// to whichever jam is on today). Add &event=jam-06 to pin it to one jam instead.
// People type their IG handle (or name); the matching sign-up gets attended = Y and checked_in_at = now.

function checkinPage_(eventId) {
  const html = '<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8">' +
    '<style>' +
    'body{margin:0;background:#F7EFDF;color:#1F35B3;font-family:"DM Sans",system-ui,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center}' +
    '.card{width:min(360px,88vw);background:#fff;border:2.5px solid #1F35B3;padding:26px 22px;transform:rotate(-1deg);box-shadow:6px 6px 0 #E4566A}' +
    'h1{margin:0 0 6px;font-size:28px;line-height:1.1}p{margin:0 0 16px;font-size:15px;line-height:1.4}' +
    'input{box-sizing:border-box;width:100%;font:inherit;font-size:18px;padding:12px;border:2px solid #1F35B3;background:#F7EFDF;color:#1F35B3;outline:none}' +
    'button{margin-top:12px;width:100%;font:inherit;font-size:18px;font-weight:700;padding:12px;border:2px solid #1F35B3;background:#E4566A;color:#fff;cursor:pointer}' +
    'button:disabled{opacity:.5}#msg{margin-top:14px;font-size:16px;min-height:22px}.ok{font-size:22px;font-weight:700}' +
    '</style></head><body><div class="card" id="card">' +
    '<h1>hi hi, u made it ✎</h1><p>type ur IG handle (or the name u signed up with) to check in</p>' +
    '<form id="f"><input id="who" placeholder="@yourhandle" autocomplete="off" autocapitalize="off" autofocus>' +
    '<button id="go">check me in →</button></form><div id="msg"></div></div>' +
    '<script>' +
    'var ev=' + JSON.stringify(String(eventId || '')) + ';' +
    'document.getElementById("f").onsubmit=function(e){e.preventDefault();var who=document.getElementById("who").value.trim();if(!who)return;' +
    'var b=document.getElementById("go"),m=document.getElementById("msg");b.disabled=true;m.textContent="checking…";' +
    'google.script.run.withSuccessHandler(function(r){b.disabled=false;' +
    'if(r.ok){document.getElementById("card").innerHTML="<h1>"+(r.again?"already checked in ✓":"ur checked in ✓")+"</h1><p class=ok>welcome to "+r.event+", "+r.name+"!</p><p>grab a seat & have fun ♡</p>";}' +
    'else m.textContent=r.error==="no_jam"?"no jam on today, hmm":"can\'t find that one. try the name u signed up with, or find daron 👋";})' +
    '.withFailureHandler(function(){b.disabled=false;m.textContent="oops, something broke. try again or find daron 👋";})' +
    '.checkIn(ev,who);};' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setTitle('laidoodle · check in')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Called from the check-in page. → { ok, name, event, again } or { ok: false, error }
function checkIn(eventId, who) {
  const flat = s => String(s || '').trim().replace(/^@+/, '').toLowerCase().replace(/\s+/g, ' ');
  const typed = flat(who);
  if (!typed) return { ok: false, error: 'not_found' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    const tz = ss.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    // the jam(s) this check-in is for: the one asked for, else every jam dated today
    const jams = {};
    readRows_(ss.getSheetByName('Events')).forEach(r => {
      const id = String(r.id).trim();
      if (id && (eventId ? id === String(eventId).trim() : asDate_(r.date, tz) === today)) jams[id] = String(r.short_title || id);
    });
    if (!Object.keys(jams).length) return { ok: false, error: 'no_jam' };

    const signups = ss.getSheetByName('Signups');
    upgradeHeaders_(signups, ['attended', 'checked_in_at'], {});
    const headers = signups.getRange(1, 1, 1, signups.getLastColumn()).getValues()[0].map(key_);
    const rows = readRows_(signups);
    const live = rows.map((s, i) => ({ s: s, i: i })).filter(x => jams[String(x.s.event_id).trim()] && !isYes_(x.s.is_cancelled));
    const hit = live.find(x => flat(x.s.instagram) === typed) || live.find(x => flat(x.s.name) === typed);
    if (!hit) return { ok: false, error: 'not_found' };

    const again = isYes_(hit.s.attended);
    signups.getRange(hit.i + 2, headers.indexOf('attended') + 1).setValue('Y');
    if (!again) signups.getRange(hit.i + 2, headers.indexOf('checked_in_at') + 1).setValue(new Date());
    return { ok: true, again: again, name: String(hit.s.name), event: jams[String(hit.s.event_id).trim()] };
  } finally {
    lock.releaseLock();
  }
}

// ---------- friend links (jams with a friend_fee) ----------
//
// Someone who signs up "bringing friends" (or as an early bird) gets a personal link:
//   https://laidoodle.my/join/?id=jam-07&with=sam-x7k2p
// Whoever signs up with it pays friend_fee, and Signups → joined_through says whose link it was.

const FRIEND_CHECK_DAYS = 3; // this many days before the jam, you get the list of links nobody used

function friendUrl_(eventId, code) {
  return SITE_URL + 'join/?id=' + encodeURIComponent(eventId) + '&with=' + encodeURIComponent(code);
}

function isEarlyWithFriends_(event, day) {
  return event.fee > 0 && event.friendFee > 0 && event.earlyFee > 0 && !!event.earlyUntil && day <= event.earlyUntil;
}

// "sam-x7k2p": their name (or IG handle when the name has no a-z) + 5 random characters, so nobody can guess it.
function friendCode_(ss, name, instagram) {
  const slug = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16);
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'; // no lookalikes (0/o, 1/i/l)
  const used = readRows_(ss.getSheetByName('Signups')).map(r => String(r.friend_code));
  let code;
  do {
    code = (slug(name) || slug(instagram) || 'friend') + '-';
    for (let i = 0; i < 5; i++) code += letters.charAt(Math.floor(Math.random() * letters.length));
  } while (used.indexOf(code) !== -1);
  return code;
}

// The sign-up a friend link belongs to → { name, code }, or null. Still works if that person cancelled.
function inviter_(ss, eventId, code) {
  const wanted = String(code || '').trim().toLowerCase();
  if (!wanted) return null;
  const hit = readRows_(ss.getSheetByName('Signups')).find(r => String(r.event_id).trim() === String(eventId).trim() && String(r.friend_code || '').trim() === wanted);
  return hit ? { name: String(hit.name).trim(), code: wanted } : null;
}

// What the form needs when a friend link is opened: only the name of the person who sent it.
function friendLink_(eventId, code) {
  const who = inviter_(SpreadsheetApp.getActive(), eventId, code);
  return who ? { ok: true, name: who.name } : { ok: false, error: 'not_found' };
}

// Recounts friends_joined for everyone with a link (cancelled friends don't count).
function countFriends_(ss) {
  const sheet = ss.getSheetByName('Signups');
  const rows = readRows_(sheet);
  const col = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_).indexOf('friends_joined') + 1;
  const live = rows.filter(r => !isYes_(r.is_cancelled));
  rows.forEach((r, i) => {
    const code = String(r.friend_code || '').trim();
    if (!code) return;
    r.count = live.filter(f => String(f.joined_through).indexOf('(' + code + ')') !== -1).length;
    if (col && String(r.friends_joined) !== String(r.count)) sheet.getRange(i + 2, col).setValue(r.count);
  });
  return rows;
}

// Runs with the daily reminders. FRIEND_CHECK_DAYS before a jam it emails you everyone who paid friend_fee
// for bringing friends but whose link nobody used, so you can message them. Early birds are never listed.
function checkFriendLinks_() {
  try {
    const ss = SpreadsheetApp.getActive();
    const tz = ss.getSpreadsheetTimeZone();
    const headers = ss.getSheetByName('Signups').getDataRange().getValues()[0].map(key_);
    if (headers.indexOf('friend_code') === -1) return;
    const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const rows = countFriends_(ss);
    const counts = signupCounts_(ss);
    readRows_(ss.getSheetByName('Events')).forEach(r => {
      if (!r.id || isHiddenRow_(r) || !(Number(r.friend_fee) > 0)) return;
      if (daysBetween_(today, asDate_(r.date, tz)) !== FRIEND_CHECK_DAYS) return;
      const event = toEvent_(r, counts[r.id] || 0, tz);
      const unused = rows.filter(s => String(s.event_id).trim() === event.id && s.friend_code && !s.count && !isYes_(s.is_cancelled) &&
        !(s.timestamp instanceof Date && isEarlyWithFriends_(event, Utilities.formatDate(s.timestamp, tz, 'yyyy-MM-dd'))));
      if (unused.length) unusedLinksMail_(ss, event, unused);
    });
  } catch (err) {
    console.error('friend link check failed: ' + err);
  }
}

function unusedLinksMail_(ss, event, people) {
  const to = String(settingsMap_(ss).notify_email || '').trim() || Session.getEffectiveUser().getEmail();
  if (!to || /^(off|no|n|none)$/i.test(to)) return;
  const more = event.fee - event.friendFee;
  const ig = p => String(p.instagram).replace(/^@?/, '');
  const notes = ['maybe their friend signed up without the link, so ask first. if no friend is coming, it\'s RM ' + more + ' more at the door.'];
  if (event.spotsLeft <= 0) notes.push('heads up: this jam is full, so their friends may not have been able to join.');
  MailApp.sendEmail({
    to: to,
    subject: '✎ friend links nobody used: ' + event.shortTitle + ' (' + people.length + ')',
    body: 'these people paid RM ' + event.friendFee + ' to bring friends to ' + event.shortTitle + ' (' + longDate_(event.date) + '), but nobody has joined with their link yet:\n\n' +
      people.map(p => '- ' + p.name + ' · @' + ig(p) + ' · ' + waLink_(p.phone)).join('\n') + '\n\n' + notes.join('\n') + '\n\n' + ss.getUrl(),
    htmlBody: '<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1d1d1d">' +
      '<p>these people paid RM ' + event.friendFee + ' to bring friends to <b>' + esc_(event.shortTitle) + '</b> (' + longDate_(event.date) + '), but nobody has joined with their link yet:</p><ul>' +
      people.map(p => '<li><b>' + esc_(p.name) + '</b> · <a href="https://instagram.com/' + encodeURIComponent(ig(p)) + '">@' + esc_(ig(p)) + '</a> · <a href="' + esc_(waLink_(p.phone)) + '">WhatsApp</a></li>').join('') +
      '</ul><p>' + notes.map(esc_).join('<br>') + '</p><p><a href="' + ss.getUrl() + '">open the sheet</a></p></div>',
    name: 'laidoodle',
  });
}

// ---------- POST: a sign-up from the form ----------

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'invalid' }); }
  if (body.action === 'play') return json_(playPass_(body)); // the gallery's front door (Pass.gs)
  if (body.website) return json_({ ok: true }); // honeypot: bots fill this, people never see it

  const required = ['event_id', 'name', 'instagram', 'phone', 'doodly', 'email'];
  body.email = String(body.email || '').trim();
  if (required.some(k => !String(body[k] || '').trim()) || !body.agree_safe || !body.agree_photos || !isEmail_(body.email)) {
    return json_({ ok: false, error: 'invalid' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    const tz = ss.getSpreadsheetTimeZone();
    const row = readRows_(ss.getSheetByName('Events')).find(r => String(r.id).trim() === body.event_id);
    if (!row || isHiddenRow_(row)) return json_({ ok: false, error: 'not_found' });

    const event = toEvent_(row, signupCounts_(ss)[row.id] || 0, tz);
    const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    if (event.date && event.date < today) return json_({ ok: false, error: 'closed' });
    if (body.waitlist) return joinWaitlist_(ss, event, body, lock);
    if (event.spotsLeft <= 0) return json_({ ok: false, error: 'full' });
    if (event.fee > 0 && (!body.paid || !body.agree_fee)) return json_({ ok: false, error: 'invalid' });
    if (event.fee > 0 && !(body.receipt && body.receipt.data)) return json_({ ok: false, error: 'receipt_missing' });

    const now = new Date();
    let receipt = '';
    const signups = ss.getSheetByName('Signups');
    upgradeHeaders_(signups, SIGNUP_HEADERS, { friends: 'friend_code' }); // adds new columns (like joined_before) without re-running setup
    // friend links: `through` = whose link they came with; `bringing` = they want a link of their own
    const through = event.fee > 0 && event.friendFee > 0 ? inviter_(ss, event.id, body.with) : null;
    const bringing = !through && !!body.bringing && event.fee > 0 && event.friendFee > 0;
    const amount = priceOn_(event, today, !!through || bringing);
    // early birds get a link too, so their friends can still pay friend_fee after the early-bird days
    const code = bringing || (!through && isEarlyWithFriends_(event, today)) ? friendCode_(ss, body.name, body.instagram) : '';
    if (event.fee > 0 && body.receipt && body.receipt.data) {
      const bytes = Utilities.base64Decode(body.receipt.data);
      if (bytes.length > MAX_RECEIPT_BYTES) return json_({ ok: false, error: 'receipt_too_big' });
      const name = receiptName_(event.shortTitle, body.name, body.receipt.name, now, tz);
      receipt = receiptFolder_(ss).createFile(Utilities.newBlob(bytes, body.receipt.type || 'application/octet-stream', name)).getUrl();
    }

    const extra = (body.extra || []).map(x => x.q + ': ' + (x.a || '')).join('\n');
    const signup = {
      timestamp: now,
      event_id: event.id,
      event: event.shortTitle,
      name: body.name,
      instagram: String(body.instagram).trim().replace(/^@+/, '').toLowerCase(), // one spelling per person: no @, lower case
      phone: body.phone,
      email: body.email,
      doodly: body.doodly,
      joined_before: body.joined_before || '', // "first time" / "joined before"; older cached pages don't ask
      source: String(body.source || '').slice(0, 120), // "how did u find laidoodle?"; older cached pages don't ask
      paid: event.fee > 0 ? (body.paid ? 'yes' : 'no') : 'free',
      amount: event.fee > 0 ? amount : '',
      friend_code: code,
      joined_through: through ? through.name + ' (' + through.code + ')' : '',
      friends_joined: code ? 0 : '',
      receipt: receipt,
      notes: body.notes || '',
      extra_answers: extra,
      agree_safe: 'yes',
      agree_fee: event.fee > 0 ? 'yes' : '',
      agree_photos: 'yes',
      agree_marketing: body.agree_marketing ? 'yes' : 'no', // the form requires it; older cached pages may not send it
      is_cancelled: 'N',
    };
    appendByHeader_(signups, signup);
    if (through) countFriends_(ss);
    lock.releaseLock(); // the sign-up is saved; the email below doesn't need to hold anyone else up
    notifyHost_(ss, event, signup);
    confirmToDoodler_(ss, event, Object.assign({ bringing: bringing }, signup));
    return json_({ ok: true, friendCode: code });
  } finally {
    lock.releaseLock();
  }
}

// ---------- waitlist: a full jam's sign-up form saves here instead ----------

// Called from doPost while it holds the lock. Saves the person to the Waitlist tab with their place in
// the queue, then emails you and them. If a spot has opened meanwhile, it says so and saves nothing.
function joinWaitlist_(ss, event, body, lock) {
  if (event.spotsLeft > 0) return json_({ ok: false, error: 'open' });
  const sheet = waitlistSheet_(ss);
  const position = readRows_(sheet).filter(r => String(r.event_id).trim() === event.id).length + 1;
  const w = {
    timestamp: new Date(),
    event_id: event.id,
    event: event.shortTitle,
    position: position,
    name: body.name,
    instagram: String(body.instagram).trim().replace(/^@+/, '').toLowerCase(),
    phone: body.phone,
    email: body.email,
    doodly: body.doodly,
    joined_before: body.joined_before || '',
    source: String(body.source || '').slice(0, 120),
    notes: body.notes || '',
    extra_answers: (body.extra || []).map(x => x.q + ': ' + (x.a || '')).join('\n'),
    agree_safe: 'yes',
    agree_photos: 'yes',
    agree_marketing: body.agree_marketing ? 'yes' : 'no',
  };
  appendByHeader_(sheet, w);
  lock.releaseLock();
  waitlistEmails_(ss, event, w);
  return json_({ ok: true, waitlist: true, position: position });
}

function waitlistSheet_(ss) {
  const sheet = ensureSheet_(ss, 'Waitlist', WAITLIST_HEADERS);
  upgradeHeaders_(sheet, WAITLIST_HEADERS, {});
  return sheet;
}

function waitlistCounts_(ss) {
  const counts = {};
  const sheet = ss.getSheetByName('Waitlist');
  if (!sheet || sheet.getLastRow() < 2) return counts;
  readRows_(sheet).forEach(r => { if (r.event_id) counts[String(r.event_id).trim()] = (counts[String(r.event_id).trim()] || 0) + 1; });
  return counts;
}

// One email to you (who joined, how to reach them) and one to them (their place in the queue).
function waitlistEmails_(ss, event, w) {
  const st = settingsMap_(ss);
  const ig = String(w.instagram).replace(/^@?/, '');
  const date = event.dayLabel + ', ' + longDate_(event.date);
  try {
    const to = String(st.notify_email || '').trim() || Session.getEffectiveUser().getEmail();
    if (to && !/^(off|no|n|none)$/i.test(to)) {
      const rows = [
        ['jam', event.shortTitle + ' · ' + date],
        ['place in line', '#' + w.position],
        ['name', w.name],
        ['instagram', '@' + ig, 'https://instagram.com/' + encodeURIComponent(ig)],
        ['phone / whatsapp', w.phone, waLink_(w.phone)],
        ['email', w.email, 'mailto:' + w.email],
        ['anything to know', w.notes],
      ].filter(r => String(r[1]).trim());
      MailApp.sendEmail({
        to: to,
        subject: '✎ waitlist #' + w.position + ': ' + w.name + ' → ' + event.shortTitle,
        body: rows.map(r => r[0] + ': ' + r[1]).join('\n') + '\n\nall waiting: ' + ss.getUrl(),
        htmlBody: '<div style="font-family:sans-serif;font-size:15px;color:#1d1d1d">' +
          '<p style="font-size:18px">✎ <b>' + esc_(w.name) + '</b> joined the waitlist for <b>' + esc_(event.shortTitle) + '</b> (#' + w.position + ')</p>' +
          '<table cellpadding="6" style="border-collapse:collapse">' +
          rows.map(r => '<tr><td style="color:#888;vertical-align:top">' + r[0] + '</td><td>' +
            (r[2] ? '<a href="' + esc_(r[2]) + '">' + esc_(r[1]) + '</a>' : esc_(r[1])) + '</td></tr>').join('') +
          '</table><p><a href="' + ss.getUrl() + '">open the Waitlist tab</a></p></div>',
        name: 'laidoodle',
      });
    }
  } catch (err) {
    console.error('waitlist email to host failed: ' + err);
  }
  try {
    const text = 'hi ' + w.name + " ✎\n\nu're on the waitlist for " + event.shortTitle + ' (' + date + '), #' + w.position + ' in line.' +
      "\n\nif a spot opens, i'll message u on whatsapp or IG, in waitlist order. nothing to pay until then." +
      '\n\nsee u soon (hopefully!),\nlaidoodle';
    const mail = {
      to: w.email,
      subject: "✎ u're on the waitlist: " + event.shortTitle + ' · ' + date,
      body: text,
      htmlBody: '<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1d1d1d;max-width:480px">' +
        '<p style="font-size:20px;margin:0 0 8px">hi ' + esc_(w.name) + ' ✎</p>' +
        "<p>u're on the waitlist for <b>" + esc_(event.shortTitle) + '</b> (' + esc_(date) + '), <b>#' + w.position + '</b> in line.</p>' +
        "<p>if a spot opens, i'll message u on whatsapp or IG, in waitlist order. nothing to pay until then.</p>" +
        '<p>see u soon (hopefully!),<br>laidoodle</p></div>',
      name: 'laidoodle',
    };
    const host = String(st.notify_email || '').trim().split(',')[0].trim();
    if (isEmail_(host)) mail.replyTo = host;
    MailApp.sendEmail(mail);
  } catch (err) {
    console.error('waitlist confirmation failed: ' + err);
  }
}

// ---------- email to you for every sign-up ----------

// Sends to Settings → notify_email (comma-separate several addresses; "off" to stop).
// If the email fails, the sign-up is still saved.
function notifyHost_(ss, event, s) {
  try {
    const to = String(settingsMap_(ss).notify_email || '').trim() || Session.getEffectiveUser().getEmail();
    if (!to || /^(off|no|n|none)$/i.test(to)) return;
    const left = Math.max(0, event.spotsLeft - 1);
    const ig = String(s.instagram).replace(/^@?/, '');
    const rows = [
      ['jam', event.shortTitle + ' · ' + event.dayLabel + ' ' + event.date + ' ' + event.timeShort],
      ['name', s.name],
      ['instagram', '@' + ig, 'https://instagram.com/' + encodeURIComponent(ig)],
      ['phone / whatsapp', s.phone, waLink_(s.phone)],
      ['email', s.email, 'mailto:' + s.email],
      ['how doodly', s.doodly],
      ['joined before?', s.joined_before],
      ['found us via', s.source],
      ['paid', s.paid + (s.amount ? ' · RM ' + s.amount : '')],
      ['joined through', s.joined_through],
      ['their friend link', s.friend_code ? friendUrl_(event.id, s.friend_code) : '', s.friend_code ? friendUrl_(event.id, s.friend_code) : ''],
      ['marketing ok', s.agree_marketing],
      ['receipt', s.receipt ? 'open receipt' : '', s.receipt],
      ['anything to know', s.notes],
      ['extra answers', s.extra_answers],
      ['cost note', event.costRemark],
      ['spots left', left + ' / ' + event.capacity],
    ].filter(r => String(r[1]).trim());
    const html = '<div style="font-family:sans-serif;font-size:15px;color:#1d1d1d">' +
      '<p style="font-size:18px">✎ <b>' + esc_(s.name) + '</b> just signed up for <b>' + esc_(event.shortTitle) + '</b></p>' +
      '<table cellpadding="6" style="border-collapse:collapse">' +
      rows.map(r => '<tr><td style="color:#888;vertical-align:top">' + r[0] + '</td><td>' +
        (r[2] ? '<a href="' + esc_(r[2]) + '">' + esc_(r[1]) + '</a>' : esc_(r[1]).replace(/\n/g, '<br>')) + '</td></tr>').join('') +
      '</table><p><a href="' + ss.getUrl() + '">open the sheet</a></p></div>';
    const text = rows.map(r => r[0] + ': ' + (r[2] && r[0] === 'receipt' ? r[2] : r[1])).join('\n');
    MailApp.sendEmail({
      to: to,
      subject: '✎ new sign-up: ' + s.name + ' → ' + event.shortTitle + ' (' + left + ' spots left)',
      body: text,
      htmlBody: html,
      name: 'laidoodle',
    });
  } catch (err) {
    console.error('sign-up email failed: ' + err); // shows under Executions in Apps Script
  }
}

// Run this from the Apps Script editor to check sign-up emails work. Any problem shows up as a red error.
function testEmail() {
  const ss = SpreadsheetApp.getActive();
  const setting = String(settingsMap_(ss).notify_email || '').trim();
  const to = setting || Session.getEffectiveUser().getEmail();
  console.log('notify_email in Settings: "' + setting + '" → sending to: ' + to);
  console.log('emails left today: ' + MailApp.getRemainingDailyQuota());
  if (/^(off|no|n|none)$/i.test(to)) throw new Error('notify_email is set to "' + to + '", so emails are switched off');
  MailApp.sendEmail({ to: to, subject: '✎ laidoodle test email', body: 'if u can read this, sign-up emails work ✎', name: 'laidoodle' });
  console.log('sent ✓ (check Inbox, Spam, and "All Mail" — emails to yourself sometimes skip the inbox)');
}

// ---------- confirmation email to the person who signed up ----------

// The when / where / cost / bring table and your contact links, shared by the confirmation and reminder emails.
function jamEmailParts_(ss, event, s) {
  const st = settingsMap_(ss);
  const ig = String(st.host_instagram || '').trim();
  const wa = /^(off|no|none)$/i.test(String(st.host_whatsapp || '').trim()) ? '' : String(st.host_whatsapp || '').trim();
  const host = String(st.notify_email || '').trim();
  const when = event.dayLabel + ', ' + longDate_(event.date) + ' · ' + event.timeRange;
  const amount = Number(s.amount) || priceOn_(event, Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
  let cost = event.fee > 0 ? 'RM ' + amount + (event.feeIncludes ? ' · includes ' + event.feeIncludes : ' commitment fee') + ' · non-refundable' + (s.paid === 'yes' ? ' (paid ✓)' : '')
    : 'free · just order something at the café ☕';
  if (event.costRemark) cost += '\n+ ' + event.costRemark;

  // [label, text, link?]
  const details = [
    ['when', when],
    ['where', event.venue, /^https?:\/\//.test(event.mapUrl) ? event.mapUrl : ''],
    ['cost', cost],
    ['bring', BRING_[event.format] || BRING_.doodle],
  ];
  const contact = [];
  if (wa) contact.push(['WhatsApp', wa, waLink_(wa)]);
  if (ig) contact.push(['IG', ig, 'https://instagram.com/' + encodeURIComponent(ig.replace(/^@/, ''))]);

  const cell = v => esc_(v).replace(/\n/g, '<br>');
  const link = r => r[2] ? '<a href="' + esc_(r[2]) + '" style="color:#2b3a9e">' + cell(r[1]) + '</a>' : cell(r[1]);
  const replyTo = host && isEmail_(host.split(',')[0].trim()) ? host.split(',')[0].trim() : '';
  return {
    contact: contact,
    contactText: contact.map(c => c[0] + ' ' + c[1]).join(' or ') || 'DM me',
    contactHtml: fallback => contact.length ? contact.map(c => c[0] + ' ' + link(c)).join(' or ') : fallback,
    tableHtml: '<table cellpadding="6" style="border-collapse:collapse;background:#f5eedc;border-radius:10px">' +
      details.map(r => '<tr><td style="color:#888;vertical-align:top">' + r[0] + '</td><td>' + link(r) + '</td></tr>').join('') +
      '</table>',
    tableText: details.map(r => r[0] + ': ' + r[1] + (r[2] ? ' (' + r[2] + ')' : '')).join('\n'),
    replyTo: replyTo, // replies come to you
  };
}

function confirmToDoodler_(ss, event, s) {
  try {
    const x = jamEmailParts_(ss, event, s);
    // their personal friend link (friend_fee jams): what to do with it depends on how they signed up
    const url = s.friend_code ? friendUrl_(event.id, s.friend_code) : '';
    const more = event.fee - event.friendFee;
    const lead = s.bringing ? 'send ur friends this link!' : 'wanna bring friends?';
    const why = s.bringing
      ? "this only saves ur spot. each friend signs up with ur link and pays RM " + event.friendFee + ' too. if no one joins with it, it\'s RM ' + more + ' more for u at the door.'
      : 'with ur link they pay RM ' + event.friendFee + ' too, even after the early bird ends.';
    const friendsHtml = url ? '<p style="margin:16px 0 0;padding:10px 12px;background:#fbe3e6;border:2px dashed #E4566A">' +
      '<b>' + lead + '</b> ' + esc_(why) + '<br><a href="' + esc_(url) + '" style="color:#2b3a9e">' + esc_(url) + '</a></p>' : '';
    const friendsText = url ? '\n\n' + lead + ' ' + why + '\n' + url : '';
    const html = '<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1d1d1d;max-width:480px">' +
      '<p style="font-size:20px;margin:0 0 8px">hi ' + esc_(s.name) + ', u\'re in! ✎</p>' +
      '<p style="margin:0 0 14px">see u at <b>' + esc_(event.shortTitle) + '</b>' + (event.title && event.title !== event.shortTitle ? ' (' + esc_(event.title) + ')' : '') + '.</p>' +
      x.tableHtml + friendsHtml +
      '<p style="margin:16px 0 0"><b>questions? ask me anything</b> on ' + x.contactHtml('IG') + ' ✎</p>' +
      '<p style="margin:10px 0 0"><b>can\'t make it?</b> please let me know so someone else can take ur spot: ' + x.contactHtml('DM me') + '.</p>' +
      '<p style="margin:10px 0 0;color:#666">if the date or venue changes, i\'ll let u know on WhatsApp or IG.</p>' +
      '<p style="margin:16px 0 0">see u soon,<br>laidoodle</p></div>';
    const text = 'hi ' + s.name + ", u're in! ✎\n\nsee u at " + event.shortTitle + '.\n\n' +
      x.tableText + friendsText +
      '\n\nquestions? ask me anything on ' + x.contactText + ' ✎' +
      "\ncan't make it? please let me know so someone else can take ur spot: " + x.contactText + '.' +
      "\nif the date or venue changes, i'll let u know on WhatsApp or IG.\n\nsee u soon,\nlaidoodle";
    const mail = {
      to: s.email,
      subject: "✎ u're in: " + event.shortTitle + ' · ' + event.dayLabel + ', ' + longDate_(event.date),
      body: text,
      htmlBody: html,
      name: 'laidoodle',
    };
    if (x.replyTo) mail.replyTo = x.replyTo;
    MailApp.sendEmail(mail);
  } catch (err) {
    console.error('confirmation email failed: ' + err);
  }
}

// ---------- reminder emails (3 days and 1 day before; Settings → reminder_days) ----------

// Runs every day around 10am (setup() starts the timer). Emails everyone signed up for a jam that is
// exactly N days away, for each N in reminder_days, and writes the send time into reminded_Nd so nobody
// gets the same reminder twice. Then sends you a short summary.
function sendReminders() {
  runReminders_(false);
  checkFriendLinks_();
}

function runReminders_(dryRun) {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const days = reminderDays_(ss);
  const result = { sent: [], noEmail: [], failed: [] };
  if (!days.length) return result;

  const signups = ss.getSheetByName('Signups');
  if (!dryRun) upgradeHeaders_(signups, reminderColumns_(ss), {}); // e.g. you changed reminder_days to 7,3,1
  const headers = signups.getRange(1, 1, 1, signups.getLastColumn()).getValues()[0].map(key_);
  const now = new Date();
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const counts = signupCounts_(ss);

  // jams (not hidden) that are exactly N days away today
  const due = {};
  readRows_(ss.getSheetByName('Events')).forEach(r => {
    if (!r.id || isHiddenRow_(r)) return;
    const left = daysBetween_(today, asDate_(r.date, tz));
    if (days.indexOf(left) !== -1) due[String(r.id).trim()] = { event: toEvent_(r, counts[r.id] || 0, tz), days: left };
  });

  readRows_(signups).forEach((s, i) => {
    const jam = due[String(s.event_id).trim()];
    if (!jam || isYes_(s.is_cancelled) || /^cancell?ed$/i.test(String(s.status))) return;
    const col = headers.indexOf('reminded_' + jam.days + 'd');
    if (col === -1 || String(s['reminded_' + jam.days + 'd']).trim()) return;      // already reminded
    if (s.timestamp instanceof Date && Utilities.formatDate(s.timestamp, tz, 'yyyy-MM-dd') >= today) return; // signed up today: the confirmation is enough
    const who = { name: s.name, phone: s.phone, jam: jam };
    const email = String(s.email || '').trim();
    if (!isEmail_(email)) return result.noEmail.push(who);
    if (dryRun) return result.sent.push(who);
    try {
      if (MailApp.getRemainingDailyQuota() < 2) throw new Error('daily email limit reached');
      MailApp.sendEmail(reminderMail_(ss, jam.event, { name: s.name, email: email, paid: String(s.paid), amount: s.amount }, jam.days));
      signups.getRange(i + 2, col + 1).setValue(now);
      result.sent.push(who);
    } catch (err) {
      console.error('reminder to ' + email + ' failed: ' + err);
      result.failed.push(Object.assign(who, { error: String(err) }));
    }
  });

  if (!dryRun) remindSummary_(ss, result);
  return result;
}

function reminderMail_(ss, event, s, days) {
  const x = jamEmailParts_(ss, event, s);
  const soon = days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days';
  const html = '<div style="font-family:sans-serif;font-size:15px;line-height:1.5;color:#1d1d1d;max-width:480px">' +
    '<p style="font-size:20px;margin:0 0 8px">hi ' + esc_(s.name) + ' ✎</p>' +
    '<p style="margin:0 0 14px">just a reminder: <b>' + esc_(event.shortTitle) + '</b> is <b>' + soon + '</b>!</p>' +
    x.tableHtml +
    '<p style="margin:16px 0 0;padding:10px 12px;background:#fff3a8;border:2px dashed #e0a800;border-radius:10px">' +
    '<b>can\'t make it?</b> please tell me asap on ' + x.contactHtml('DM me') + ' so someone else can take ur spot 🙏</p>' +
    '<p style="margin:12px 0 0"><b>questions? ask me anything</b> ✎</p>' +
    '<p style="margin:16px 0 0">see u soon,<br>laidoodle</p></div>';
  const text = 'hi ' + s.name + ' ✎\n\njust a reminder: ' + event.shortTitle + ' is ' + soon + '!\n\n' +
    x.tableText +
    "\n\n‼ can't make it? please tell me asap on " + x.contactText + ' so someone else can take ur spot 🙏' +
    '\nquestions? ask me anything ✎\n\nsee u soon,\nlaidoodle';
  const mail = {
    to: s.email,
    subject: (days === 1 ? '✎ see u tomorrow: ' : days === 0 ? '✎ see u today: ' : '✎ ' + days + ' days to go: ') +
      event.shortTitle + ' · ' + event.dayLabel + ', ' + longDate_(event.date),
    body: text,
    htmlBody: html,
    name: 'laidoodle',
  };
  if (x.replyTo) mail.replyTo = x.replyTo;
  return mail;
}

// One email to you on days reminders go out: who got one, and who has no email (message them yourself).
function remindSummary_(ss, r) {
  try {
    if (!r.sent.length && !r.noEmail.length && !r.failed.length) return;
    const to = String(settingsMap_(ss).notify_email || '').trim() || Session.getEffectiveUser().getEmail();
    if (!to || /^(off|no|n|none)$/i.test(to)) return;
    const jamName = j => j.event.shortTitle + ' (' + (j.days === 1 ? 'tomorrow' : j.days + ' days to go') + ')';
    const groups = {};
    ['sent', 'noEmail', 'failed'].forEach(kind => r[kind].forEach(w => {
      const g = groups[w.jam.event.id] = groups[w.jam.event.id] || { jam: w.jam, sent: [], noEmail: [], failed: [] };
      g[kind].push(w);
    }));
    const person = w => esc_(w.name) + (String(w.phone).trim() ? ' · <a href="' + esc_(waLink_(w.phone)) + '">WhatsApp ' + esc_(w.phone) + '</a>' : '');
    let html = '<div style="font-family:sans-serif;font-size:15px;color:#1d1d1d">';
    let text = '';
    Object.keys(groups).forEach(id => {
      const g = groups[id];
      html += '<p style="font-size:17px;margin:14px 0 4px">✎ <b>' + esc_(jamName(g.jam)) + '</b></p>';
      text += jamName(g.jam) + '\n';
      if (g.sent.length) {
        html += '<p style="margin:0">sent ' + g.sent.length + ' reminder' + (g.sent.length > 1 ? 's' : '') + ': ' + g.sent.map(w => esc_(w.name)).join(', ') + '</p>';
        text += 'sent ' + g.sent.length + ': ' + g.sent.map(w => w.name).join(', ') + '\n';
      }
      if (g.noEmail.length) {
        html += '<p style="margin:6px 0 0"><b>no email for these, message them yourself:</b><br>' + g.noEmail.map(person).join('<br>') + '</p>';
        text += 'no email, message them yourself: ' + g.noEmail.map(w => w.name + (String(w.phone).trim() ? ' (' + waLink_(w.phone) + ')' : '')).join(', ') + '\n';
      }
      if (g.failed.length) {
        html += '<p style="margin:6px 0 0;color:#b00020"><b>couldn\'t send to:</b> ' + g.failed.map(w => esc_(w.name) + ' (' + esc_(w.error) + ')').join(', ') + '</p>';
        text += "couldn't send to: " + g.failed.map(w => w.name + ' (' + w.error + ')').join(', ') + '\n';
      }
      text += '\n';
    });
    html += '<p><a href="' + ss.getUrl() + '">open the sheet</a></p></div>';
    MailApp.sendEmail({ to: to, subject: '✎ reminders sent: ' + Object.keys(groups).map(id => groups[id].jam.event.shortTitle).join(', '), body: text, htmlBody: html, name: 'laidoodle' });
  } catch (err) {
    console.error('reminder summary failed: ' + err);
  }
}

// Run this from the Apps Script editor: emails YOU a sample reminder for the next jam (nothing is marked
// in the sheet), and lists who would get a real reminder today.
function testReminder() {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const counts = signupCounts_(ss);
  const next = readRows_(ss.getSheetByName('Events'))
    .filter(r => r.id && !isHiddenRow_(r) && asDate_(r.date, tz) >= today)
    .sort((a, b) => asDate_(a.date, tz).localeCompare(asDate_(b.date, tz)))[0];
  if (!next) throw new Error('no upcoming jam in the Events tab to make a sample from');
  const event = toEvent_(next, counts[next.id] || 0, tz);
  const to = String(settingsMap_(ss).notify_email || '').trim().split(',')[0].trim() || Session.getEffectiveUser().getEmail();
  console.log('reminder_days: ' + (reminderDays_(ss).join(', ') || 'off'));
  MailApp.sendEmail(reminderMail_(ss, event, { name: 'test', email: to, paid: '' }, daysBetween_(today, event.date)));
  console.log('sample reminder for ' + event.shortTitle + ' sent to ' + to + ' ✓ (check Inbox, Spam and All Mail)');
  const r = runReminders_(true);
  console.log('today the timer would remind: ' + (r.sent.map(w => w.name + ' (' + w.jam.event.shortTitle + ')').join(', ') || 'nobody') +
    (r.noEmail.length ? ' · no email: ' + r.noEmail.map(w => w.name).join(', ') : ''));
  const timer = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendReminders');
  console.log(timer ? 'daily timer is on ✓' : 'daily timer is OFF: run setup to start it');
}

// Settings → reminder_days "3,1" → [3, 1]. "off" / empty → [].
function reminderDays_(ss) {
  const v = String(settingsMap_(ss).reminder_days === undefined ? '3,1' : settingsMap_(ss).reminder_days).trim();
  if (/^(off|no|n|none)?$/i.test(v)) return [];
  return v.split(/[^0-9]+/).filter(Boolean).map(Number).filter((d, i, a) => a.indexOf(d) === i);
}

function reminderColumns_(ss) {
  return reminderDays_(ss).map(d => 'reminded_' + d + 'd');
}

// One daily timer for sendReminders (re-running setup replaces it rather than adding another).
function installReminders_(ss) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendReminders').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(10).inTimezone(ss.getSpreadsheetTimeZone()).create();
}

// "2026-11-11", "2026-11-14" → 3
function daysBetween_(from, to) {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(to))) return NaN;
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}

// WhatsApp chat link. Local Malaysian numbers ("011 3921 4061") get the 60 country code,
// and so do mobile numbers whose leading 0 the sheet dropped ("125318358").
function waLink_(phone) {
  let d = String(phone).replace(/\D/g, '');
  if (/^0\d{8,10}$/.test(d)) d = '60' + d.slice(1);
  else if (/^1\d{7,9}$/.test(d)) d = '60' + d;
  return 'https://wa.me/' + d;
}

function isEmail_(v) {
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(v));
}

// "2026-11-14" → "Nov 14"
function longDate_(iso) {
  const m = String(iso).match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!m) return String(iso);
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] + ' ' + Number(m[3]);
}

function esc_(v) {
  return String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---------- feedback: copy each jam's form answers into one Feedback tab ----------

// Fixed columns first; every question from your forms gets its own column after these (added as they appear).
const FEEDBACK_HEADERS = ['event_id', 'event', 'timestamp', 'response_key'];

// Runs every day around 11am (setup() starts the timer); you can also run it by hand.
// For every jam with a feedback_sheet link in Events, copies answers not copied before into Feedback.
// Your forms and their response sheets are only read, never changed.
function syncFeedback() {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const out = ensureSheet_(ss, 'Feedback', FEEDBACK_HEADERS);
  upgradeHeaders_(out, FEEDBACK_HEADERS, {});
  const done = {};
  readRows_(out).forEach(r => { if (r.response_key) done[r.response_key] = true; });
  let added = 0;
  readRows_(ss.getSheetByName('Events')).forEach(ev => {
    const url = String(ev.feedback_sheet || '').trim();
    if (!ev.id || !/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url)) return;
    try {
      const src = feedbackSource_(url);
      const values = src.getDataRange().getValues();
      if (values.length < 2) return;
      const questions = values[0].map(h => String(h).trim());
      upgradeHeaders_(out, questions.filter(q => q && key_(q) !== 'timestamp'), {});
      values.slice(1).forEach(v => {
        if (v.every(c => c === '' || c === null)) return;
        const answer = {};
        questions.forEach((q, i) => { if (q) answer[key_(q)] = v[i] instanceof Date ? Utilities.formatDate(v[i], tz, 'yyyy-MM-dd HH:mm:ss') : v[i]; });
        const key = ev.id + '|' + (answer.timestamp || '') + '|' + (answer['your email'] || answer['your name'] || '');
        if (done[key]) return;
        answer.event_id = ev.id;
        answer.event = ev.short_title;
        answer.response_key = key;
        appendByHeader_(out, answer);
        done[key] = true;
        added++;
      });
    } catch (err) {
      console.error('feedback for ' + ev.id + ' could not be read: ' + err); // shows under Executions in Apps Script
    }
  });
  console.log('syncFeedback: ' + added + ' new answer(s) copied.');
  return added;
}

// The tab the link points at (its #gid=…), or the first tab.
function feedbackSource_(url) {
  const book = SpreadsheetApp.openByUrl(url);
  const gid = (url.match(/[#&?]gid=(\d+)/) || [])[1];
  return (gid && book.getSheets().find(sh => String(sh.getSheetId()) === gid)) || book.getSheets()[0];
}

// One daily timer for syncFeedback (re-running setup replaces it rather than adding another).
function installFeedbackSync_(ss) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncFeedback').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncFeedback').timeBased().everyDays(1).atHour(11).inTimezone(ss.getSpreadsheetTimeZone()).create();
}

// ---------- helpers ----------

function readRows_(sheet) {
  const values = sheet.getDataRange().getValues();
  const headers = values.shift().map(key_);
  return values.map(v => {
    const o = {};
    headers.forEach((h, i) => { o[h] = v[i] === null || v[i] === undefined ? '' : v[i]; });
    return o;
  });
}

function settingsMap_(ss) {
  const s = {};
  ss.getSheetByName('Settings').getDataRange().getValues().slice(1).forEach(r => { s[String(r[0]).trim()] = r[1]; });
  return s;
}

// Only these settings are sent to the site (receipt_folder stays private).
function readSettings_(ss) {
  const s = settingsMap_(ss);
  return {
    hostInstagram: String(s.host_instagram || ''),
    bankText: String(s.bank_text || ''),
    paymentQr: imageUrl_(String(s.payment_qr || '')),
  };
}

function signupCounts_(ss) {
  const counts = {};
  readRows_(ss.getSheetByName('Signups')).forEach(r => {
    if (!r.event_id || isYes_(r.is_cancelled) || /^cancell?ed$/i.test(String(r.status))) return;
    counts[r.event_id] = (counts[r.event_id] || 0) + 1;
  });
  return counts;
}

// Writes values under the matching header, so extra columns you add yourself are left alone.
function appendByHeader_(sheet, data) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_);
  const row = headers.map(h => (h in data ? safeCell_(data[h]) : ''));
  sheet.appendRow(row);
}

// Header text → the name the script uses. "isHidden? (Y/N)" → is_hidden, "isCancelled? (Y/N)" → is_cancelled,
// anything else is just lower-cased, so small spelling/spacing changes in those two headers don't matter.
function key_(header) {
  const text = String(header).trim();
  const flat = text.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (flat.indexOf('ishidden') === 0) return 'is_hidden';
  if (flat.indexOf('iscancel') === 0 || flat.indexOf('iscancl') === 0) return 'is_cancelled';
  return text.toLowerCase();
}

// Y / yes / true / ticked checkbox (and the old words "hidden" / "cancelled") count as yes.
function isYes_(v) {
  return v === true || /^(y|yes|true|hidden|cancell?ed)$/i.test(String(v).trim());
}

function isHiddenRow_(r) {
  return isYes_(r.is_hidden) || /^hidden$/i.test(String(r.status || ''));
}

// Stops "+60…" turning into a number and "=…" turning into a formula.
function safeCell_(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

// The price on a given day (YYYY-MM-DD): early_fee up to and including early_until, then fee.
// People coming with friend(s) pay friend_fee instead, whenever that is cheaper.
function priceOn_(event, day, withFriends) {
  const solo = event.earlyFee > 0 && event.earlyUntil && day <= event.earlyUntil ? event.earlyFee : event.fee;
  return withFriends && event.friendFee > 0 ? Math.min(solo, event.friendFee) : solo;
}

// The "bring" line in confirmation and reminder emails, per format (keep in step with formats.js on the site).
const BRING_ = {
  'doodle': 'your own pens / markers / pencils / crayons (no watercolors or anything messy please)',
  'vision-board': "just urself! materials are provided. optional: ur own art materials, magazines, books or photos for ur vision board",
};

function asDate_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return String(v).trim();
}

// Sheets turns "2pm" into a time value; turn it back into "2pm" / "2:30pm".
function asTime_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'h:mma').toLowerCase().replace(':00', '');
  return String(v).trim();
}

function lines_(v) {
  return String(v || '').split(/\n|\s*;\s*/).map(s => s.trim()).filter(Boolean);
}

// A cell of photos → image URLs. Each line is a Drive folder link (every image inside, A→Z by name)
// or a single image link. Folder listings are cached for 10 minutes so pages stay fast.
function photoList_(cell) {
  const out = [];
  lines_(cell).forEach(line => {
    const folder = line.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/);
    if (folder) folderImages_(folder[1]).forEach(u => out.push(u));
    else out.push(imageUrl_(line));
  });
  return out;
}

function folderImages_(id) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('photos-v2:' + id);
  if (hit) return JSON.parse(hit);
  const files = [];
  try {
    const it = DriveApp.getFolderById(id).getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (String(f.getMimeType()).indexOf('image/') !== 0) continue;
      makeViewable_(f);
      files.push({ name: f.getName(), id: f.getId() });
    }
  } catch (err) {
    return []; // wrong link or no access: show no photos rather than break the page
  }
  const urls = files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map(f => driveImage_(f.id));
  cache.put('photos-v2:' + id, JSON.stringify(urls), 600);
  return urls;
}

// Google Drive share links → direct image URLs (the file must be shared as "anyone with the link").
// Single Drive files are also switched to "anyone with the link" (checked once every 6 hours).
function imageUrl_(url) {
  const m = String(url).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
  if (!m) return String(url).trim();
  const cache = CacheService.getScriptCache();
  if (!cache.get('viewable:' + m[1])) {
    try { makeViewable_(DriveApp.getFileById(m[1])); } catch (err) { /* not yours or no access */ }
    cache.put('viewable:' + m[1], '1', 21600);
  }
  return driveImage_(m[1]);
}

// Visitors' browsers can only load a Drive image that is shared as "anyone with the link".
// Photo files are set that way here, so you don't have to share each one by hand.
// (Only photo files and the payment QR pass through this. Receipts never do.)
function makeViewable_(file) {
  try {
    const access = file.getSharingAccess();
    if (access !== DriveApp.Access.ANYONE && access !== DriveApp.Access.ANYONE_WITH_LINK) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
  } catch (err) { /* e.g. a work/school account that blocks public sharing */ }
}

// =w1600 asks Google for a resized JPEG/PNG: loads fast and also works for iPhone HEIC photos.
function driveImage_(id) {
  return 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
