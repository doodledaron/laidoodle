# laidoodle 来涂鸦

just come and doodle ✎ A mobile-first site for small-circle doodle jams.

Live at **https://laidoodle.my/** (the old https://doodledaron.github.io/laidoodle/ address redirects there)

## How it works

```
 the site (GitHub Pages)  ── reads jams ──▶  Apps Script  ◀──▶  your Google Sheet
 index / event / signup   ── sends sign-ups ─▶ (Code.gs)          Events | Signups | Settings
                                                      └─ receipts ──▶ your Drive receipts folder
```

- **The Google Sheet is your admin panel.** You never need to edit code to run jams.
- **`apps-script/Code.gs`** is the only "backend": one file attached to the sheet. It hands the jams to the site and writes sign-ups into the sheet. It never sends sign-up details (phones, IGs) to the site.
- **The site** is plain HTML/CSS/JS. You only touch it to change the design or wording.

---

## One-time setup (~10 min)

1. Create a new Google Sheet (name it e.g. `laidoodle`).
2. **Extensions → Apps Script**. Delete what's there, paste in everything from [`apps-script/Code.gs`](apps-script/Code.gs), and press 💾 Save.
3. In the function dropdown at the top, pick **`setup`** and press **Run**. Google asks for permission: choose your account → *Advanced* → *Go to … (unsafe)* → *Allow*. (It says "unsafe" because the script is yours and not verified by Google. It only touches this sheet and its own Drive folder.)
   This creates the **Events**, **Signups** and **Settings** tabs (with sample jams). Running it again later is safe: it only adds what's missing.
4. **Deploy → New deployment** → ⚙️ type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. Put that URL into `data.js` → `apiUrl: 'https://script.google.com/macros/s/…/exec'` and push (or send it to Claude to do it).

Until step 5 is done, the site shows sample jams and **sign-ups are not saved**.

---

## Day to day: everything happens in the sheet

Changes show up on the site the next time someone loads the page. No redeploys.

### Add / edit / remove a jam (Events tab)

| column | what to put | example |
| --- | --- | --- |
| `id` | short unique name, used in links. **Don't change it after people sign up.** | `jam-06` |
| `isHidden? (Y/N)` | `Y` takes it off the site; `N` or empty shows it (pick from the dropdown) | `N` |
| `short_title` | shown on the home list and the form | `Doodle Jam #06` |
| `title` | the big heading on the event page | `autumn leaves & lemon tea` |
| `date` | the jam's date. It moves to "past jams" automatically after this day. | `2026-11-14` |
| `start_time` / `end_time` | | `2pm` / `5pm` |
| `venue_short` | home list (keep it short) | `café TBD` |
| `venue` | event page | `Kopi Kopi, Jalan 1` |
| `map_url` | Google Maps link (optional) | |
| `fee` | RM amount. `0` = free: the site says *"just order something at the café"* and the payment step is skipped. Paid jams always say it's a **non-refundable commitment fee** (jam page, payment step, tick box, emails). | `10` |
| `fee_includes` | paid jams only: what the fee covers, shown as "RM 10 · includes …" | `1 drink + snacks` |
| `cost_remark` | optional free text shown under the cost (event page + payment step), for anything extra | `another RM 10 will be collected at the café for food` |
| `capacity` | max people. Spots left are counted automatically. | `8` |
| `photos` | event photos, shown at the top of a **past** jam's page (not used on upcoming jams): a Google Drive **folder** link (every image in it is shown, A→Z by file name), or single image links one per line | |
| `cafe_photos` | café photos: a Drive folder link, or image links one per line. **Upcoming** jams show them as the swipe photos at the top of the page; **past** jams show them in a "the café" section below (hidden if empty). | |
| `extra_questions` | extra questions just for this jam, one per line | `dietary needs?` |
| `doodlers` | only for old jams from before sign-ups were in the sheet; otherwise leave it empty and it counts sign-ups | `9` |
| `thumbnail` | the cover picture on the home page's upcoming list and past jams: one Drive image link (a folder link uses its first image). Optional: without it, upcoming jams show no picture and past jams use the first of `photos`. | |
| `announced_at` | for your tracking only (the site ignores it): when you posted the jam. Lets the dashboard measure how fast it fills. | `2026-11-18 12:00` |
| `cost_total` | for your tracking only: what the jam cost you in RM (venue, drinks, snacks, materials) | `240` |
| `feedback_sheet` | for your tracking only: link to this jam's feedback form responses sheet. Once a day its answers are copied into the **Feedback** tab. | |
| `map_area` | where the café is, for the home page's **where we've explored** map. Pick an area from the dropdown (e.g. `Bangsar`, `PJ`, `Shah Alam`), or type `lat, lng` for a spot that isn't listed. Approximate is fine: it's a doodle map. Empty = no pin. Past jams get an orange pin (joined by a dashed "journey" line); upcoming jams get a dashed "next stop" pin. | `Bangsar` |
| `format` | which kind of jam, which sets the jam page's tag, materials, how it works, bring-your-own and inspo. Empty = normal doodle jam. The kinds and their wording live in `formats.js` (add a new kind there, then type its name here). | `vision-board` |
| `early_fee` | optional early-bird price in RM. `fee` is then the normal price after the cutoff. | `45` |
| `early_until` | the **last** day of the early-bird price (Malaysia time). From the next day the site, form and emails use `fee`. | `2026-12-06` |
| `friend_fee` | optional price **each**, in RM, for people who come with friend(s). Turns on **friend links** (below). | `45` |

- **Photo folders:** just paste the folder link. The script switches each photo in it to *anyone with the link* so visitors can see it (your receipts folder is never touched). New photos you drop into a folder show up on the site within ~10 minutes.
- **Add a jam:** add a row.
- **Edit:** change the cell.
- **Remove:** set `isHidden? (Y/N)` to `Y` (better than deleting the row, because the sign-ups keep their link to it).

### Sign-ups (Signups tab)

A row is added for each person who signs up. For paid jams a receipt upload is required. It's saved in your receipts folder as **`event - name - date time`** (e.g. `Doodle Jam #05 - Ron - 2026-10-04 15.30.12.png`, same time as the `timestamp` column), and the `receipt` column links to it.

- **Someone cancels:** set their `isCancelled? (Y/N)` cell to `Y` and the spot opens up again.
- **`source`** is their answer to *"how did u find laidoodle?"* on the form: `@laidoodle_ IG`, `@doodledaron IG`, `@laidoodle_ Threads`, `@doodledaron Threads`, `A friend`, or `Other: …`. It has a dropdown with the same choices plus `Personal invite`, for people you add by hand.
- **`attended`:** after a jam, set `Y` for people who came and `N` for no-shows (pick from the dropdown). The dashboard uses it for the show-up rate.
- You can add your own columns (e.g. `confirmed`, `notes to self`). The script only fills in its own columns and leaves yours alone.
- Tip: **Data → Create a filter** on `event_id` shows one jam's list.
- `amount` is the RM charged at sign-up (early-bird, with-friends or normal price).
- **Friend links** (jams with a `friend_fee`): when it's cheaper than today's price, the payment step offers *"bringing friend(s)"*. They get a personal link, e.g. `join/?id=jam-07&with=sam-x7k2p`; whoever signs up with it pays `friend_fee`. Early birds get a link too, so their friends can still pay `friend_fee` later.
  - `friend_code` is their own link's code, `joined_through` is whose link they came with, and `friends_joined` counts who used theirs.
  - 3 days before the jam you get an email listing everyone who paid `friend_fee` to bring friends but whose link nobody used (early birds are never listed). It runs with the daily reminders.

### Waitlist (Waitlist tab)

When a jam is full, its page shows **join the waitlist →**, and the same form saves people to the **Waitlist** tab instead of Signups. There's no payment step. The tab is created by the first waitlist sign-up.

- Each row has the person's details and `position`, their place in line for that jam (1, 2, 3…). You get a "✎ waitlist #N" email, and they get a "u're on the waitlist" email.
- **A spot opens:** set the cancelled person's `isCancelled? (Y/N)` to `Y`, then message the first person in line for that jam (WhatsApp/IG). Note it in `contacted`. They sign up through the normal form. Anyone browsing can also take the spot, so message them quickly.
- The jam page shows how many are waiting ("this jam is full · 3 waiting").

### The gallery's play button (Passes tab)

The home page's **play** button opens the 3D gallery ([its own repo](https://github.com/doodledaron/laidoodle-gallery)). The gallery asks for an IG handle (with or without the @) and `apps-script/Pass.gs` lets them in if that handle has `attended = Y` on any jam in Signups and isn't cancelled.

- **So: fill in `attended` after every jam.** An empty cell counts as "didn't come".
- Each person's pass works on **2 devices**. The **Passes** tab makes itself the first time and remembers them.
- **New phone?** Clear their `device_1` and `device_2` cells. `turned_away` counts tries on a third device.
- **Who's playing?** The **Plays** tab gets one row per visit: when, handle, name, and `first time`, `new device` or `came back`. `times_played` in Passes is each person's total. Opening the page again within 5 minutes is the same visit. Tester-word visits aren't written down. It's for your eyes only: the site never reads it.
- `host_instagram` in Settings gets in too (also on 2 devices).
- **Testing?** Type the word from Settings → `tester_word` instead of a handle. It always opens, on any number of devices (at least 8 letters, numbers, dots or underscores). Keep it private; change it and every device that used it is asked again.
- It's a front door, not a lock: the gallery's files are public.
- **One-time setup:** paste `Pass.gs` into Apps Script as a new file named `Pass`, add its one line to `doPost` (see the top of the file), then **Deploy → Manage deployments → New version**.

### Sign-up emails

Every new sign-up emails you the details: name, IG (tap to open), WhatsApp (tap to chat), how doodly, whether they joined before, paid, a receipt link, their answers, and spots left. It goes to `notify_email` in Settings. Gmail lets a script send about 100 emails a day, far more than a jam needs. If an email ever fails, the sign-up is still saved.

### Confirmation email to the doodler

The form asks for an email address. Right after signing up, the person gets a "u're in!" email with when / where (with the map link) / cost / what to bring, plus: *can't make it? let me know on WhatsApp `host_whatsapp` or IG `host_instagram`*. If they reply, the reply goes to your `notify_email`.

### Reminder emails (3 days + 1 day before)

Every day around **10am** the script checks the jams. For a jam that's exactly 3 days or 1 day away, everyone signed up gets a reminder: when / where / cost / bring, plus a highlighted *"can't make it? please tell me asap on WhatsApp … or IG … so someone else can take ur spot"*.

- **Skipped:** cancelled sign-ups (`isCancelled? = Y`), hidden or past jams, and people who signed up that same day (they just got the confirmation).
- **Never twice:** the send time goes into the `reminded_3d` / `reminded_1d` columns in Signups. Clear a cell to send that reminder again the next morning.
- **Summary to you:** on days reminders go out, `notify_email` gets one email listing who was reminded. It also lists anyone with **no email** (people who signed up before the email field existed), with WhatsApp links so you can message them yourself.
- **Check it:** in Apps Script, run **`testReminder`**. It emails *you* a sample reminder for the next jam, marks nothing, and its log shows who the timer would remind today and whether the timer is on.
- **Change the days:** Settings → `reminder_days` (e.g. `7,3,1`). `off` stops reminders.
- The daily timer is started by `setup` (Apps Script → ⏰ Triggers shows it). It runs the latest **saved** code, so no redeploy is needed for reminders.

### Feedback tab

Keep making a Google Form per jam as usual. Paste the link to its **responses sheet** into that jam's `feedback_sheet` cell (Events). Every day around **11am** the script copies new answers into the **Feedback** tab, one row per answer, tagged with the jam's `event_id`. Each question gets its own column, so the same question across jams lines up.

- Your forms and their response sheets are only read, never changed.
- Answers are never copied twice (the `response_key` column remembers them).
- **Run it now:** in Apps Script, run **`syncFeedback`**. The first time, Google asks for permission again, because the script now reads your feedback sheets too.
- The daily timer is started by `setup`.

### Posts tab: Instagram and Threads stats

`apps-script/Stats.gs` copies your posts from **@laidoodle_** and **@doodledaron** on Instagram and Threads into the **Posts** tab, one row per post (Stories are skipped: their stats only last 24 hours).

- **Sync:** press **Sync data** on the dashboard (it opens the web app with `?action=sync`), or use the sheet's **laidoodle → Sync social stats** menu. A sync can run at most once every 2 minutes.
- Each sync refreshes the stats columns (`reach`, `views`, `likes`, `comments`, `saves`, `shares`, `reposts`, `follows`, `profile_visits`). It fills `format` and `event_id` only when they're empty (`event_id` = the next jam after the post's date; fix it if it's wrong), and never touches `hook`, `first_slide` or `notes`.
- Threads has no reach, so `views` is the number to compare there. Threads reposts and quotes are added together in `reposts`.
- Rows you add by hand (no `post_id`) are left alone.
- **Threads is switched off for now** (`SYNC_THREADS = false` at the top of `Stats.gs`). Set it to `true` once the Threads tokens work.

**One-time setup** (Meta's screens change now and then; ask Claude if a step looks different):

1. Paste `apps-script/Stats.gs` into Apps Script as a second file named `Stats` (＋ → Script).
2. On [developers.facebook.com](https://developers.facebook.com) create an app with the **Instagram API with Instagram login** use case, and a second app with the **Access the Threads API** use case.
   - Instagram permissions: `instagram_business_basic`, `instagram_business_manage_insights`.
   - Threads permissions: `threads_basic`, `threads_manage_insights`.
3. In each app, **App roles → Roles → Add people**: add @laidoodle_ and @doodledaron as **Instagram testers** / **Threads testers**, then accept the invites in each account (Instagram and Threads: Settings → Website permissions / Apps and websites → Tester invites).
4. Generate a token for each account in the app dashboard (Instagram: *API setup with Instagram login → Generate access tokens*; Threads: *User token generator*).
5. In Apps Script, **⚙️ Project Settings → Script Properties**, add one property per token. **Never put tokens in the sheet, the chat or this repo (it's public).**

   | property | account |
   | --- | --- |
   | `IG_LAIDOODLE_TOKEN` | @laidoodle_ on Instagram |
   | `IG_DOODLEDARON_TOKEN` | @doodledaron on Instagram |
   | `THREADS_LAIDOODLE_TOKEN` | @laidoodle_ on Threads |
   | `THREADS_DOODLEDARON_TOKEN` | @doodledaron on Threads |

6. Run **`testStats`**: its log says OK or what's wrong for each account, and writes nothing.
7. Run **`setup`** (adds the Posts columns and a weekly timer that keeps tokens fresh), then **Deploy → Manage deployments → New version** (the sync link is part of the web app).

Tokens last 60 days; the script refreshes them weekly, so they don't run out. If one does fail, you get one email a day about it.

### Settings tab

| key | value |
| --- | --- |
| `host_instagram` | `@doodledaron` |
| `bank_text` | shown under the QR on the payment step |
| `payment_qr` | Drive link to your payment QR image (shared as *anyone with the link*) |
| `receipt_folder` | Drive folder link where receipts are saved. Keep this folder's sharing **Restricted**: receipts have people's names and bank details. |
| `notify_email` | who gets an email for every new sign-up (filled with your own address by `setup`). Several addresses: separate with commas. `off` stops the emails. |
| `host_whatsapp` | your WhatsApp number (`setup` fills in `011 39214061` if empty). Shown in the confirmation email as "questions? ask me anything" and "can't make it?". Local numbers starting with 0 get Malaysia's 60 added for the chat link. `off` hides it. |
| `reminder_days` | days before a jam to send reminder emails (default `3,1`). `off` stops them. |

### If you edit `Code.gs` later

The live site keeps using the old version until you run **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same.

---

## Prod and UAT (testing)

| branch | site | uses |
| --- | --- | --- |
| `main` | https://laidoodle.my/ | your real sheet (`apiUrl` in `data.js`) |
| `uat` | https://laidoodle.my/uat/ | a test copy of the sheet (`uatApiUrl`), or sample data if that's empty |

- Try changes on `uat` first. When they look good, merge `uat` into `main`.
- Both sites come from the same code. The UAT site spots that it's under `/uat/`, uses `uatApiUrl`, shows a yellow **UAT** ribbon, and hides itself from search engines.
- `.github/workflows/deploy.yml` publishes both branches whenever either one changes. One-time setup: **Settings → Pages → Source → GitHub Actions**.
- **Test sheet:** in your real sheet, use **File → Make a copy**. The copy includes the script. In the copy:
  1. In Settings, point `receipt_folder` at a test folder.
  2. Run `setup`.
  3. Deploy it as a web app.
  4. Put that `/exec` URL in `uatApiUrl`.

## Files

| file | what |
| --- | --- |
| `index.html` → **`/`** | home: title, keyword tapes, upcoming + past jams, where we've explored map, house rules, FAQ |
| `map.js` | the hand-drawn Klang Valley map (no map service, nothing to sign up for) |
| `jam/index.html` → **`/jam/?id=…`** | jam details |
| `join/index.html` → **`/join/?id=…`** | sign-up form (3 steps for free jams, 4 for paid) |
| `404.html` | friendly "page not found" |
| `event.html`, `signup.html` | old addresses: forward to `jam/` and `join/` so old shared links still work |
| `data.js` | `apiUrl` + sample data + small shared helpers |
| `styles.css` | all styling |
| `apps-script/Code.gs` | the Google Sheet backend |
| `apps-script/Pass.gs` | who may enter the 3D gallery (another file in the same Apps Script project) |
| `apps-script/Stats.gs` | Instagram and Threads stats into the Posts tab (second file in the same Apps Script project) |

Preview locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
