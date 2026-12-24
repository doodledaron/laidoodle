/**
 * laidoodle gallery pass: lets people who have been to a jam into the 3D gallery.
 * A second (or third) file in the same Apps Script project as Code.gs.
 *
 * The gallery sends an IG handle. It opens when that handle has attended = Y on any jam in Signups (cancelled rows don't count).
 * Each person's pass works on PASS_DEVICES devices. They are remembered in the Passes tab, which makes itself the first time.
 *
 *   Someone changed phones?   Clear their device_1 and device_2 cells.
 *   Let someone in by hand?   Put Y in "attended" on their row in Signups.
 *   Testing?                  Type the word from Settings → tester_word instead of a handle: it always opens, on any number of devices.
 *                             Keep it to yourself. Change the word and every device that used it is asked again.
 *
 * Code.gs needs one line for this, at the top of doPost:   if (body.action === 'play') return json_(playPass_(body));
 */

const PASS_DEVICES = 2;
const PASS_HEADERS = ['handle', 'name', 'device_1', 'device_2', 'first_played', 'last_played', 'turned_away']; // turned_away: tries on a third device

// "@Sam.Doodles ", "sam.doodles", "https://www.instagram.com/sam.doodles/?hl=en" → "sam.doodles"
function igHandle_(v) {
  return String(v || '').trim().toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
}

// body: { handle, device, again }. `device` is a random id the phone made up for itself. `again` = it was let in before and is only checking.
// → { ok, name } or { ok: false, error: 'not_found' | 'full' | 'signed_out' | 'busy' | 'invalid' }
function playPass_(body) {
  const handle = igHandle_(body.handle);
  const device = String(body.device || '');
  if (!/^[a-z0-9._]{1,40}$/.test(handle) || !/^[A-Za-z0-9-]{16,64}$/.test(device)) return { ok: false, error: 'invalid' };

  const word = igHandle_(settingsMap_(SpreadsheetApp.getActive()).tester_word);
  if (word.length >= 8 && handle === word) return { ok: true, name: 'boss' }; // nothing is written down: testers don't use up devices

  const cache = CacheService.getScriptCache();
  const misses = Number(cache.get('pass-misses')) || 0;
  if (misses > 200) return { ok: false, error: 'busy' }; // somebody is trying a long list of names: rest for a few minutes

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    const came = readRows_(ss.getSheetByName('Signups')).filter(r => igHandle_(r.instagram) === handle && isYes_(r.attended) && !isYes_(r.is_cancelled));
    const isHost = handle === igHandle_(settingsMap_(ss).host_instagram);
    if (!came.length && !isHost) {
      cache.put('pass-misses', String(misses + 1), 600);
      return { ok: false, error: 'not_found' };
    }
    const name = came.length ? String(came[came.length - 1].name).trim() : 'boss'; // the name from their latest jam

    const isNew = !ss.getSheetByName('Passes');
    const sheet = ensureSheet_(ss, 'Passes', PASS_HEADERS);
    if (isNew) sheet.getRange('A:D').setNumberFormat('@'); // plain text, so a handle or an id never turns into a number
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(key_);
    const set = (row, key, value) => sheet.getRange(row, headers.indexOf(key) + 1).setValue(value);
    const rows = readRows_(sheet);
    const i = rows.findIndex(r => igHandle_(r.handle) === handle);
    const now = new Date();

    if (i === -1) {
      if (body.again) return { ok: false, error: 'signed_out' };
      appendByHeader_(sheet, { handle: handle, name: name, device_1: device, first_played: now, last_played: now, turned_away: 0 });
      return { ok: true, name: name };
    }
    const slots = [];
    for (let n = 1; n <= PASS_DEVICES; n++) slots.push('device_' + n);
    if (!slots.some(k => String(rows[i][k]) === device)) {
      if (body.again) return { ok: false, error: 'signed_out' }; // its cell was cleared: ask for the handle again
      const free = slots.find(k => !String(rows[i][k] || '').trim());
      if (!free) {
        set(i + 2, 'turned_away', (Number(rows[i].turned_away) || 0) + 1);
        return { ok: false, error: 'full' };
      }
      set(i + 2, free, device);
    }
    set(i + 2, 'last_played', now);
    return { ok: true, name: name };
  } finally {
    lock.releaseLock();
  }
}
