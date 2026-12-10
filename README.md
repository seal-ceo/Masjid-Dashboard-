# Digital Masjid Prayer Time Dashboard (9:16 Portrait Kiosk)

A full-screen, portrait-oriented (9:16 vertical display) Digital Masjid Prayer Time Dashboard designed for Windows PC/kiosk monitors. Features real-time astronomical prayer calculations, automatic GPS/IP location detection, Open-Meteo live weather synchronization, a 5-second Arabic/English <-> Malayalam bilingual alternator, automated Adhan/Iqamah/Saf/Screensaver transitions, and an integrated admin settings drawer.

## Quick Start (Browser Preview)

You can open `index.html` directly in Chrome/Edge or serve it locally:

```powershell
npx serve .
```

Press **`S`** or click the top-right **Masjid Name** (`MASJID AHLUL ISLAM`) to open the **Admin Settings Drawer** and test every state on demand in the **Demo / State Tester** tab.

## Windows Kiosk Setup (Electron)

1. Install dependencies (outside sandbox / with network access):
   ```powershell
   npm install
   ```
2. Launch in borderless full-screen portrait kiosk mode (`alwaysOnTop`, `powerSaveBlocker`, cursor auto-hide):
   ```powershell
   npm start
   ```
3. Build a Windows installer (auto-launches on Windows login):
   ```powershell
   npm run build:win
   ```

## Verify Astronomical Engine

```powershell
node tests/verify-engine.js
```
