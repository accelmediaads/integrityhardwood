# Hardwood Flooring Estimator

A browser-based app for building hardwood flooring job estimates and generating
branded PDF bids. Works offline; when online, jobs, Settings, and shop roles
sync automatically across every device on your Netlify site.

## Features

- **Automatic cloud sync** — no sync code. One Netlify site = one shop. Edits
  save locally first, then upload when the device is connected.
- **Shop login** with a permanent **Admin** role (full access) and a default
  **Crew** role (create/edit drafts + view schedule). Admin can create more
  roles under **Settings → Backup & Access**.
- **Start New Estimate**, worksheet, materials, live totals, bid PDF, schedule.

## Tech stack

- Vite + React 19 + TypeScript
- Tailwind CSS v4
- Zustand (`persist`) for local cache
- Netlify Functions + Blobs for shop sync
- `@react-pdf/renderer` for PDF generation

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173 (sync needs Netlify or VITE_SYNC_URL)
npm run build
npm run preview
npm test
```

Default passwords (override with env or change in Settings):

- Admin: `VITE_OWNER_PASSWORD` or `owner`
- Crew: `VITE_EMPLOYEE_PASSWORD` or `crew`

## Deploy (Netlify)

1. Push this repo to GitHub and import it in [Netlify](https://app.netlify.com).
2. Build settings come from `netlify.toml` (`npm run build`, publish `dist`,
   functions in `netlify/functions`).
3. Site settings → **Environment variables** (then redeploy):
   - **`HW_SYNC_SALT`** — long random string (required for sync). Server-only;
     devices never enter a sync code.
   - Optional: `VITE_OWNER_PASSWORD` / `VITE_EMPLOYEE_PASSWORD` for initial
     Admin / Crew passwords.
4. Open the site URL on each device and sign in. Jobs, Settings, and roles stay
   in sync automatically when online.

Offline: keep working; the header shows **Offline — will sync when connected**.
When the network returns, the app merges and uploads on its own.

For phone home-screen use: open the HTTPS Netlify URL in Safari → **Add to
Home Screen**.

## How pricing is calculated

For each estimate:

1. `worksheetLabor` = sum of `hours x hourlyRate` across worksheet lines
2. `areaLabor` = sum of each area's hours x `areaHourlyRate`
3. `laborTotal` = `worksheetLabor + areaLabor`
4. `materialsTotal` = worksheet + catalog materials
5. `subtotal` = `laborTotal + materialsTotal + tripFee`
6. `markup` / `tax` / `grandTotal` as configured in Settings

## Data & privacy

Local cache: `localStorage` (`hw-estimator-estimates`, `hw-estimator-settings`,
`hw-estimator-auth`). Cloud mirror: Netlify Blobs for this site only. Clearing
browser data removes the local copy; cloud data remains until overwritten by
another synced device. Use **Settings → Backup & Access** for JSON export.
