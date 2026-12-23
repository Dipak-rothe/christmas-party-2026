# Christmas Party 2026 — Mobile RSVP Website

A festive, mobile-first Christmas Party RSVP website with animations, interactive gift-box suggestion box, **cloud database storing responses directly in Excel/Google Sheets format**, and a PIN-protected Organizer Excel Dashboard.

## What's Inside

- `index.html` — Mobile-first 6-screen RSVP experience:
  1. **Are you in for the Christmas Party?** (`Yes` / `No` — if `No`, locks the device with a Thank You card so they cannot re-enter).
  2. **Select Your Bungalow** (`A1–A3`, `B1–B8`, `C1–C13`, `D1–D4`, `E1–E7` — 35 bungalows total).
  3. **Guest Details** (Adults & Children steppers with live total).
  4. **Food Preference** (`Pure Veg`, `Non-Veg`, or `Both` with guest count split).
  5. **Drink Preference** (`Hard Drink`, `Soft Drink`, or `Both` with guest count split).
  6. **Christmas Menu + Interactive Gift Box** (all 16 menu items + tap-to-open animated Gift Box containing the suggestion box).
- `admin.html` — Organizer Excel Panel (Default PIN: `2512`, changeable in `config.js`):
  - Live counts (Bungalows Yes, Adults, Kids, Veg/Non-Veg, Hard/Soft, Declined)
  - Visual Bungalow Status Map (`A1–E7`)
  - Gift Box Suggestions list
  - **One-click real Excel (`.xlsx`) download** (3 sheets: `RSVP Responses`, `Summary Totals`, `Menu Checklist`)
  - CSV download backup
- `google-apps-script/Code.gs` — Free **Cloud Spreadsheet Database** backend (Google Sheets, natively downloadable as `.xlsx` Excel anytime!).
- `config.js` — Single file to customize event date/time/venue, cloud URL, Admin PIN, bungalows, and menu.

## Connect the Cloud Database (Excel / Google Sheets) — 3 Minutes

1. Go to [Google Sheets](https://sheets.google.com) and create a new blank spreadsheet (e.g., `Christmas Party 2026 RSVPs`).
2. Click **Extensions → Apps Script**.
3. Delete any default code, paste the full contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs), and click **Save**.
4. Click **Deploy → New deployment**.
5. Choose type: **Web app**.
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
6. Click **Deploy**, approve permissions, and copy the **Web app URL** (ends with `/exec`).
7. Open [`config.js`](config.js) and paste the URL into `CLOUD_WEBHOOK_URL`:
   ```js
   CLOUD_WEBHOOK_URL: "https://script.google.com/macros/s/YOUR_ID_HERE/exec",
   ```
8. Done! Every RSVP is now stored live in your cloud spreadsheet with two auto-formatted tabs (`RSVPs` and `Summary` with Excel formulas). You can click **File → Download → Microsoft Excel (.xlsx)** in Google Sheets anytime, or use **Download Excel (.xlsx)** inside `admin.html`.

## How to Host Online for Free (Share on WhatsApp!)

Since the site is pure HTML/CSS/JS (no build step required), drag-and-drop this entire folder into:
- **Netlify Drop** (`https://app.netlify.com/drop`) — instant shareable HTTPS link in 10 seconds, or
- **GitHub Pages** / **Firebase Hosting**.

## Security & Lockout Note

- When a guest taps **No** (or submits **Yes**), their browser is permanently locked using `localStorage` + a cookie so they see the Thank You / RSVP Ticket card on revisit and cannot enter again.
- Once connected to Google Sheets, duplicate submissions for the **same bungalow** are also blocked at the cloud database level.
- To test the flow again on your own phone/browser, open `admin.html` (PIN: `2512`) and click **Unlock This Browser (Test Again)**.
