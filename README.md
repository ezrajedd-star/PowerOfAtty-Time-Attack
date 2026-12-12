# Power of Atty Timing

Power of Atty Timing is the live timing and results app for **Power of Atty**, a Time Attack event run by **Ubec Mags**. It is hosted at https://powerofatty.vercel.app.

Competitors and spectators open the site on their phones and watch results update live, with no login. Operators enter lap times in the **Input Terminal**. Every lap of every event is kept in Cloud Firestore.

## How the event works

- **Classes**, always shown in this order: Street, Super Street, Mod, Pro-Mod, Open, EV. Every class has the same plain label; there are no class colors.
- **Entry** = car number + driver + car + class.
  - A driver can enter several classes. Each class entry has its own laps.
  - Two drivers can share one car number.
  - Entries are added on race day in the Input Terminal; there is no pre-registration.
- **Sessions** are open-ended. An operator taps **Start Session N** when the next one begins.
- **Laps:** each entry gets 3 laps per session.
- **Result:** an entry's result is its **single fastest counting lap**. There is no cumulative time.
- **Times** are entered and shown as `M:SS.sss` and stored as integer milliseconds.
- **Penalties** are whole seconds. Corrected time = lap time + penalty, and the corrected time is what ranks. Every lap shows the raw time, the penalty (`+2s`) and the corrected time.
- **DNF / DNS** laps are recorded but never count.
- **A 4th lap in a session:**
  - The terminal warns, but still saves it.
  - The operator then picks one lap of that session to **exclude**. The excluded lap stays visible, struck through and marked EXCLUDED, and the choice can be swapped.
  - Until the operator chooses, only the first 3 laps count, and the terminal keeps showing "choose a lap to exclude".
- **Ranking:**
  - Ties share a position (1, 2, 2, 4).
  - Each row shows the gap to the leader and the interval to the car ahead; tied rows show `+0.000`.
  - Entries without a counting lap go last, unranked, shown as `NO TIME`, `DNF` or `DNS`.
- **Hidden entries** (disqualified) are not ranked and viewers don't see them. Operators see them greyed out with a **Show** button.
- **Atty cars:** cars once owned by Atty. Jed Neri have their driver and car shown in **gold**, on the results, the big screen, the On Track banner and the terminal. A "Gold · Atty's car" key appears whenever one is entered.

## Using the app

### Viewers (no login)
- **Header:** logos, event name, date, venue, and **LIVE · Session N** or **FINAL RESULTS**.
- **On Track** banner: the car currently running.
- **Two tabs:**
  - **Overall:** every class in one ranking.
  - **By Class:** one table per class.
- Tap a row to see all its laps by session.
  - Rows whose best lap just improved flash green.
  - The fastest lap is purple.
- **Records** tab: the Kartzone track records, fastest first. Places are recomputed from the times, and ties share a place.
- **Events** opens past events, read-only. Imported past results (the 2025 event) show official best laps only: no From/Laps columns, no lap detail. **Share** shows a QR code, Copy link and the phone's native share.
- **Big screen** (`/display`, or `/display?event=<id>` for a past event) is a full-screen TV/projector mode.
  - It alternates two views every 15 seconds (`SCREEN_DURATION_MS` in `src/components/Display.tsx`), with no paging:
    - **Overall:** the whole field on one screen. Rows shrink to fit; a big field splits into two halves side by side.
    - **By class:** every class with entries in its own panel. The panels go in one row or wrap onto two or three (6 classes are usually 3 × 2), whichever gives the biggest readable text; each row of panels is as tall as its busiest class needs.
  - **Esc** exits the big screen.
  - A QR code sits in the corner, and the screen is kept awake (Wake Lock API).

### Operators
1. Tap **Operator login** and type the shared password (there is no username). The device stays signed in until **Sign out**.
2. Open **Input Terminal**. On a laptop or tablet it fits one screen with no page scrolling: the **ledger** on the left, the input form in the middle, and (on wide screens) the selected entry's laps and the entry list on the right. On a phone the form comes first and the ledger sits under it.
   - **Ledger:** every lap input of the event, newest first, from every operator. Each row shows the time it was entered, car, driver, class, session and lap, the time (with any penalty), and whether it is **in the results**: ✓ *Best lap* or ✓ *Included*, or ✗ with the reason (*Excluded*, *4th lap: pick one to exclude*, *DNF*, *DNS*, *Hidden entry*). *Sending…* means the save hasn't reached the server yet (for example on patchy Wi-Fi); a red **Not saved** row means the server refused it. Tap a row to open that lap and fix it.
   - **Session:** defaults to the latest. Tap an earlier session to correct it. **Start Session N+1** asks for confirmation first.
   - **Entry:** type a car number or driver and pick a suggestion to fill all four fields. Drivers the admin pre-registered and not yet entered are listed at the bottom of **All entries** under **Pre-registered**, and also come up while typing a name: picking one fills the driver, the car (if known) and the gold flag, then jumps to Car # so only car number and class are left. A new combination becomes a new entry when you save its first lap (or tap **Add without lap**). The ☆ **Atty car** toggle by the Car label marks a new entry gold. **Edit** changes details (including the gold flag) and warns about duplicates; **Hide/Show** disqualifies or restores an entry.
   - **Time:**
     - The minutes box is pre-filled with `0`. The seconds box is focused, with a decimal keypad.
     - `45.123` saves `0:45.123`, `45.1` saves `0:45.100`, and `1:02.345` typed in the seconds box works too.
     - Press Enter or **Save lap**. The terminal moves to the next lap, clears the time, resets the penalty to 0 and refocuses the seconds box.
   - **Penalty:** − / + buttons in 1-second steps, from 0 to 60.
   - **DNF / DNS** buttons save the lap with no time.
   - **Lap grid:** tap a lap to edit, delete, exclude or include it.
   - **On Track:** **Set On Track** marks the selected entry as the car on track. Saving a lap for that entry clears it automatically; **Clear** clears it by hand.
3. **Export CSV** (under the results) downloads every lap plus the standings.

When an event is **finalized**, the terminal is read-only for operators and shows "Event finalized".

### Admin
Sign in with **Admin sign-in (Google)** (small link at the bottom) using the admin Google account. The admin can do everything an operator can, plus the **Admin** tab:
- **Operator password:** set it the first time, or change it. Changing it signs every operator out on every device.
- **Create event** (name, date, venue) and **Set current** (the event the board, terminal and big screen show).
- **Finalize** an event: the board shows FINAL RESULTS, operators can no longer change it, and On Track is cleared. **Reopen** undoes it.
- **Edit** an event's name, date and venue.
- **Historical data:** one-time loads, from data in `src/seed/`:
  - **Kartzone top 30 track records** into the Records tab.
  - **Power of Atty by Rota Time Attack (2025)** as a finalized past event (`bestLapsOnly`), one lap per class entry. The current event doesn't change.
- **Records tab:** Add record, and Edit, Hide/Show or Delete each record. Hidden records stay listed for the admin, greyed out, but viewers don't see them and they aren't ranked.
- **Drivers & cars** (pre-registration, kept across events): paste a list, one driver per line, `Name, Car`, `Name - Car` or tab-separated (a spreadsheet paste works). The car is optional, for drivers who don't know yet. End a line with `*` for an Atty car. Repeats (same driver and car) are skipped. Tap a row's ☆ to mark or unmark it gold: matching entries (same driver and car) in the current event change too. Each row can be edited or removed; **Clear list** empties it.
- **Reset data:** deletes one event's entries and laps, clears On Track and starts the sessions over (back to "Starting soon"; an operator taps **Start Session 1**).
  - It offers a JSON backup download first and asks twice; the final button is locked for 3 seconds.
  - The event itself and all other events are kept.

## Commands

```sh
npm install        # install dependencies
npm run dev        # dev server at http://localhost:3000 (also serves /api/* using .env.local)
npm run lint       # type-check (tsc --noEmit)
npm test           # unit tests (Vitest)
npm run build      # production build into dist/
npm run preview    # serve the production build
```

Node.js 24 (pinned in `package.json` "engines", which Vercel follows). The Firebase Admin libraries need a Node version that can load ES modules from CommonJS; on an older runtime the login functions fail to start.

## Project layout

```
api/                          Vercel Functions
  operator-login.ts           POST /api/operator-login
  admin/set-operator-password.ts
server/                       Server-only code used by api/ (and by the dev server)
  handlers.ts                 Login + set-password handlers
  password.ts                 scrypt hashing with a random salt, timingSafeEqual
  rateLimit.ts                5 failures / 10 min → 10-minute lock, per hashed IP
  firebaseAdmin.ts            Firestore (firebase-admin) and tokens, from FIREBASE_SERVICE_ACCOUNT
  tokens.ts                   Custom tokens and ID-token checks with jose (not firebase-admin/auth)
  startupError.ts             JSON error if a function's code fails to load
src/
  lib/timeUtils.ts            Parse and format times (pure)
  lib/standings.ts            Counting laps, best lap, ranking, gaps (pure). Used by board, big screen and CSV
  lib/csv.ts                  CSV export
  lib/entries.ts              Entry matching and suggestions
  lib/classes.ts              Classes and their order
  data.ts                     Firestore reads and writes
  hooks/                      Auth (roles, operator sign-out on password change) and live listeners
  components/                 Board, ResultsTable, Terminal, AdminPanel, Display, ShareModal, …
  firebaseConfig.ts           Firebase web config (public)
firestore.rules               Security rules (publish in the Firebase console)
public/                       Logos, PWA icons, favicon, link-preview image
tests/                        Vitest tests
```

### Data model (Firestore)

```
config/public                      { currentEventId, passwordVersion }       public read; admin write (passwordVersion: server only)
secrets/*                          operator password hash, login rate-limit  no client access
events/{eventId}                   { name, date, venue, status: "open"|"final", sessionCount,
                                     onTrack: { entryId, session } | null, bestLapsOnly?, createdAt, updatedAt }
events/{eventId}/entries/{entryId} { carNumber, driverName, car, class, attyCar?, isHidden,
                                     laps: { [lapId]: { session, lapNumber, status, timeMs, penaltySec,
                                                        excluded, enteredAt } },
                                     touchedLaps: [lapId, ...], updatedAt }
records/{recordId}                 { driver, car, timeMs, year | null, class, isHidden, updatedAt }
                                                                             public read; admin write
roster/{id}                        { driverName, car, attyCar, updatedAt }   staff read; admin write
```

- Record classes are free text: the track records use their own names (Open, Proto, Modified, ...), not the six event classes.

- A viewer needs two listeners per event (the event doc and its entries), plus `config/public` to know which event is current.
- `timeMs` is `null` for DNF/DNS laps.
- Firestore rules cannot loop over the laps, so every write that changes laps also lists the changed lap ids in `touchedLaps` (at most 4: a save, edit, delete or exclusion). The rules accept the write only if every changed lap is in that list, and validate each listed lap.

## Authentication

- **Viewers** need no login.
- **Admin:** Google sign-in. The account is `ezrajedd@gmail.com`, compared in lowercase and required to have a verified email.
  - It is hard-coded in `firestore.rules` and in `src/firebase.ts` (UI only).
  - The server reads it from `ADMIN_EMAIL`, which defaults to the same address.
- **Operators:** one shared password.
  1. `POST /api/operator-login` checks the password against the scrypt hash in `secrets/operatorPassword`.
  2. On success it returns a Firebase custom token with claims `{ role: "operator", pwv }`.
  3. Firestore rules accept operator writes only when `pwv` equals `config/public.passwordVersion`.
- **Changing the password** (`POST /api/admin/set-operator-password`, admin ID token in `Authorization: Bearer`) increments `passwordVersion`. That voids every operator token at once, and each operator device signs itself out with a message.
- **Brute-force protection:** after 5 wrong passwords in 10 minutes from one IP, login is refused for 10 minutes. Only a hash of the IP is stored.
- **Why not `firebase-admin/auth`:** it `require()`s `jwks-rsa`, which `require()`s the ES-module-only `jose`, and Vercel's Node runtime refuses that, so the functions crashed on start. `server/tokens.ts` signs the custom token with the service-account key and checks ID tokens against Google's public keys, using `jose` directly. Only Firestore goes through firebase-admin.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Vercel → Project → Settings → Environment Variables (all environments); `.env.local` for local dev | The service-account key JSON, on one line. Used only by the server functions to sign operator tokens, verify the admin and read/write `secrets/*`. **Never commit it and never prefix it with `VITE_`.** |
| `ADMIN_EMAIL` | Same (optional) | Admin Google account for the server. Defaults to `ezrajedd@gmail.com`. If you change it, change `firestore.rules` and `src/firebase.ts` too. |

The Firebase **web** config is not secret and lives in `src/firebaseConfig.ts`. Until it is filled in, the site shows "Firebase is not configured yet".

## Setup, step by step

1. **Create the Firebase project.**
   - In https://console.firebase.google.com, choose **Add project** (for example `power-of-atty`). This must be a new project, separate from Stage Clock.
   - In **Project settings → General → Your apps**, add a **Web app**.
   - Copy its config values into `src/firebaseConfig.ts` and commit.
2. **Enable Firestore:** **Build → Firestore Database → Create database**, production mode, a region near the Philippines (for example `asia-southeast1`).
3. **Enable Google sign-in:** **Build → Authentication → Get started → Sign-in method → Google → Enable**.
4. **Authorize the domain:** **Authentication → Settings → Authorized domains → Add domain** → `powerofatty.vercel.app`.
5. **Service-account key:**
   - Go to **Project settings → Service accounts → Generate new private key**. A JSON file downloads.
   - In Vercel, add it as `FIREBASE_SERVICE_ACCOUNT`, pasting the whole JSON as the value, for all environments.
   - Delete the downloaded file afterwards, or keep it somewhere private. Never commit it.
6. **Publish the rules:** **Firestore Database → Rules**. Paste the contents of `firestore.rules` and click **Publish**.
7. **Create the Vercel project:**
   - At https://vercel.com/new, import this GitHub repository and name the project **`powerofatty`**, so the domain is `powerofatty.vercel.app`.
   - Framework preset: Vite. Production branch: `main`. Every push to `main` deploys automatically; other branches get preview deployments.
   - Add the environment variables from step 5, then **Redeploy** if the first deploy ran without them.
8. **First sign-in:**
   1. Open https://powerofatty.vercel.app and tap **Admin sign-in (Google)** with the admin account.
   2. In **Admin**, set the operator password.
   3. Create the first event with **Make it the current event** ticked.
   4. Give the operators the password.

## Not in scope

No AI features, no individual operator accounts, no cumulative times or championship points, and no timing hardware or transponder integration.
