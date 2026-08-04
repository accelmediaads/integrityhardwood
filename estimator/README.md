# Hardwood Flooring Estimator

A local-first, offline web app for building hardwood flooring job estimates and
generating branded PDF bids. All data is saved on your device (browser
storage) - there is no login and nothing is sent to a server.

## Features

- **Start New Estimate** with customer info, dates (estimate / start /
  completion), and job details (floor type, notes).
- **Areas & Measurements**: add rooms, closets, and staircases. Rooms/closets
  are measured `length x width x quantity` (auto-totals floor sq ft);
  staircases are counted by steps + landings. Each area generates labor hours
  (sq ft x hrs/sqft, stairs x hrs/stair, landings x hrs/landing) and takes a
  per-area **complexity %** that adds time for difficult areas. Total floor
  area auto-fills the Square Feet field.
- **Worksheet** of labor categories. Each line has `hours`, `hourly rate`, and
  `materials`; line total = `(hours x rate) + materials`. Add, remove, and
  reorder lines. Area labor is added on top of the worksheet labor.
- **Auto materials**: pick materials from a catalog (lumber, finishes,
  adhesives, abrasives). Each material has a **usable coverage** (sq ft per
  unit) and finishes have a **coats** count, so quantities auto-calculate from
  the job's square footage: `qty = ceil(sqft x coats x (1 + waste%) / coverage)`.
  Any quantity can be switched to manual. **Lumber wider than the adhesive
  threshold (default 4in) automatically adds its adhesive line.** A waste %
  (default 10) is configurable in Settings and per estimate.
- **Live totals**: labor, materials, trip fee, markup, tax, minimum charge, and
  grand total - all recalculated as you type.
- **Settings** for everything: company profile + logo, default hourly rate,
  markup %, tax %, minimum charge, trip fee, the seeded category list (with
  per-category default hours / rate / materials), and the bid terms text.
- **Bid preview + PDF**: a branded, customer-facing bid you can print or
  download as a PDF.

## Tech stack

- Vite + React 19 + TypeScript
- Tailwind CSS v4
- Zustand (with `persist`) for on-device state
- `@react-pdf/renderer` for PDF generation
- Vitest for unit tests (see `src/services/calc.test.ts`)

## Getting started

```bash
npm install
npm run dev      # start the dev server (http://localhost:5173)
npm run build    # type-check + production build
npm run preview  # preview the production build
npm test         # run unit tests
```

## Fire tablet (offline / no cell service)

Silk bookmarks are unreliable offline. For job sites with no signal, install the
app as a local Android APK — the whole UI and your estimates live on the tablet.

### Build the APK (on your PC)

```bash
npm run android:apk
```

The installable file is:

`android/app/build/outputs/apk/debug/app-debug.apk`

(You can also copy it somewhere easy to find, e.g. `releases/`.)

### Install on the Fire tablet

1. On the tablet: **Settings → Security & Privacy → Apps from Unknown Sources**
   (wording varies by Fire OS) and allow installing from your transfer method
   (Files, Silk, or USB).
2. Copy `app-debug.apk` to the tablet (USB cable, email, or shared drive).
3. Open the file on the tablet and tap **Install**.
4. Open **HW Estimator** from the app drawer — it works with airplane mode on.

Estimates stay on that tablet. When you're back on Wi‑Fi, use **Settings →
Cloud Sync** (with a deployed Netlify site) to sync with your PC.

Rebuild and reinstall after app changes:

```bash
npm run android:apk
```

This also copies the versioned APK to `releases/HW-Estimator-<version>.apk`
(for example, `HW-Estimator-0.1.0.apk`).

### Updating installed devices (in-app)

Phones/tablets can pull new builds from **Settings → Sync → App updates**
without hunting for the APK file:

1. Publish a new build on your PC:
   ```bash
   npm run android:apk      # rebuilds + copies to releases/
   npm run sync:server      # serves the APK + version info (if not already running)
   ```
2. On the device (on the same Wi‑Fi, with the Cloud site URL set), open
   **Settings → Sync** and tap **Check for update**.
3. If a newer build exists, tap **Download & install**. Android downloads the
   APK; open it to install over the current app. Estimates and settings are
   preserved.

The app compares its own build time against the APK served at
`<cloud-site-url>/api/version`, so no manual version bumping is needed. Away
from your Wi‑Fi, point the Cloud site URL at a Netlify deploy that hosts the
APK to update over the internet.

## iPhone (offline PWA)

There's no APK route on iPhone, and native iOS builds need a Mac with Xcode.
Instead the app installs as a **Progressive Web App**, which works offline
after the first visit:

1. Deploy the site to Netlify (offline install requires HTTPS, so the plain
   Wi‑Fi LAN server is not enough for iPhone).
2. On the iPhone, open the Netlify URL in **Safari**.
3. Tap **Share → Add to Home Screen**.
4. Launch **HW Estimator** from the home screen — it runs full-screen and
   keeps working with no signal.

Notes:

- Estimates are stored on the phone; use Cloud Sync (leave Cloud site URL
  blank on the Netlify PWA — it syncs same-origin) to share with other devices.
- Updates are automatic: the PWA refreshes itself next time it's opened online.
- Open the app at least occasionally so iOS doesn't reclaim its storage; Cloud
  Sync is the safety net either way.

## How pricing is calculated

For each estimate:

1. `worksheetLabor` = sum of `hours x hourlyRate` across worksheet lines
2. `areaLabor` = sum of each area's hours x `areaHourlyRate`, where an area's
   hours = base hours (from sq ft / stairs / landings) x `(1 + complexity%)`
3. `laborTotal` = `worksheetLabor + areaLabor`
4. `materialsTotal` = worksheet line materials + catalog materials, where each
   catalog material's quantity = `ceil(sqft x coats x (1 + waste%) / coverage)`
   (or a manual quantity) x unit price
5. `subtotal` = `laborTotal + materialsTotal + tripFee`
6. `markup` = `subtotal x markup%`
7. `tax` = `(subtotal + markup) x tax%`
8. `grandTotal` = `subtotal + markup + tax`, raised to `minimumCharge` if lower

Area labor rates (hours per sq ft, per stair, per landing) and the default
hourly rate are configured in **Settings**.

Defaults (categories, hours, rates, tax, markup, etc.) live in **Settings** and
are seeded from the shop's estimating worksheet. Editing settings only affects
**new** estimates; existing estimates keep their own values, which remain
editable per estimate.

## Data & privacy

Estimates and settings are stored in the browser's `localStorage`
(`hw-estimator-estimates`, `hw-estimator-settings`) as a fast local cache.
When **Cloud Sync** is enabled in Settings, the same data is also saved to
Netlify Blobs so every device using the same sync code stays in sync.

Clearing browser data for this site removes the local copy; cloud data remains
until overwritten by another synced device.

### Cloud sync setup

Merges **new and updated estimates** from every device. One device is selected
as the **Standard settings device**; it publishes worksheet categories,
pricing, materials, company details, and other Settings. All Jobs-only devices
pull that cloud standard without replacing it.

#### Same Wi‑Fi (no Netlify needed)

1. On your PC:
   ```bash
   npm run sync:server
   ```
   Leave that window open. It prints a Wi‑Fi URL like
   `http://192.168.1.42:8787`.
2. Rebuild/reinstall the APK once (so phone/tablet allow LAN HTTP):
   ```bash
   npm run android:apk
   ```
3. On each device → **Settings → Cloud Sync**:
   - **Cloud site URL** = the Wi‑Fi URL from step 1
   - **Sync code** = same secret (8+ characters) on every device
   - On the main PC, choose **Standard settings device**
   - On tablets/other devices, choose **Jobs-only device**
   - Tap **Save**, then **Sync now**

PC browser can use `http://127.0.0.1:8787` as the Cloud site URL (or open that
URL directly after `npm run build`).

Windows Firewall may ask to allow Node — allow it on private networks.

#### Netlify (Git deploy + sync from anywhere)

1. Push this repo to GitHub (already set up as its own repository).
2. In [Netlify](https://app.netlify.com): **Add new site → Import an existing
   project** → pick this GitHub repo. Build settings come from `netlify.toml`
   (`npm run build`, publish `dist`, functions in `netlify/functions`).
3. Site settings → **Environment variables** (then trigger a redeploy):
   - `HW_SYNC_SALT` — long random string (required for Cloud Sync)
   - Optional: `VITE_OWNER_PASSWORD` / `VITE_EMPLOYEE_PASSWORD` — initial shop
     login codes (you can also change them later in **Settings → Sync & Backup**)
4. After deploy, open the Netlify URL (or attach a custom domain like
   `estimator.yourdomain.com`).
5. On phone/tablet APKs: set **Cloud site URL** to that HTTPS URL. On the
   website itself, leave Cloud site URL blank. Same sync code everywhere.

Later updates: edit locally → `git push` → Netlify rebuilds automatically.
