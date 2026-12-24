# Soundings

Offline-first Electron desktop app for grounded municipal worldbuilding — combining a structured municipal almanac (neighborhoods, institutions, businesses, sites, timelines, cartographic map, and tier-adaptive realism audit) with a Forme-lite Markdown dossier editor.

## Requirements

- **Node.js** `>= 18.0.0` (with `npm`)
- Windows, macOS, or Linux

## Quick Start (Fresh Device)

1. Clone the repository:
   ```bash
   git clone <repo-url>
   cd soundings
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the app:
   - **Production / Desk mode:** `npm start` (builds and launches Electron)
   - **Development mode (with hot reload):** `npm run dev`
   - **Windows one-click launcher:** Double-click `LaunchApp.bat` (auto-installs dependencies and builds on first run if needed).
   - **macOS / Linux launcher:** `./launch-soundings.sh`

## Local Data Storage

All cities and user preferences are stored locally in Electron's `userData` directory:
- **Windows:** `%APPDATA%\soundings\cities\<city-slug>\`
- **macOS:** `~/Library/Application Support/soundings/cities/<city-slug>/`
- **Linux:** `~/.config/soundings/cities/<city-slug>/`

On first launch, **Harborview, MA** (`resources/sample-city/`) is automatically seeded into `userData/cities/harborview-ma/`. You can back up or import/restore city folders from **Settings (`Ctrl+,` / `Cmd+,`) → Storage & About**.
