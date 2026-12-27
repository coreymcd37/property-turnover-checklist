# Property Turnover Checklist

A free, offline-first checklist for move-in, move-out, and periodic property inspections. Walk a unit room by room, rate each item, attach photos, and print a clean condition report with signature lines.

**Live demo:** https://coreymcdaniel.github.io/property-turnover-checklist/

No account, no server, no tracking. Everything is stored in your own browser.

## Features

- **Property and inspection details:** address, unit number, inspection type (Move-In, Move-Out, Periodic), date, inspector, tenant names, and utility meter / key handoff notes.
- **Room-by-room checklist** preloaded with Exterior & Entry, Living Area, Kitchen, Bedroom 1, Bathroom 1, and Laundry / Utilities. Add, rename, reorder, and remove rooms, and add or remove checklist items.
- **Condition ratings** for every item: Good, Fair, Needs Repair, or N/A, plus notes and an optional estimated repair cost.
- **Local photos:** attach photos to any room or item. Photos are downscaled in the browser (longest edge 1280 px, JPEG) and stored in IndexedDB, with thumbnail previews and a remove button.
- **Summary dashboard:** completion percentage, number of items marked Needs Repair, total estimated repair cost, photo count, and a filter that shows only flagged items.
- **Auto-save:** every change is saved on the device, so refreshing, closing the tab, or losing signal does not lose work.
- **Repair CSV:** use **Finish & share → Export repair items (CSV)** for one row per Needs Repair item, including notes, estimated cost and photo count. Check notes before sharing. Photo files and inspection header details are excluded. With no flagged items the file contains just the column headings.
- **Compare two backups:** open the comparison below Finish & share, choose the two JSON files in order, and compare conditions and item notes. Matching ignores case and outer spaces. Blank, missing or duplicate names appear under Needs matching with counts for each side. N/A and unrated items have no change score. The preview does not import files, show photos, or change the printed report.
- **Backup and restore:** export the full inspection, including photos, as a single JSON file and import it on the same or another device. A sample inspection is included for a quick tour.
- **Printable report:** *Print / Save as PDF* produces a report with the property details, a flagged-issues summary with costs, room tables, photo thumbnails, and tenant and inspector signature lines.
- **Installable and offline:** a web app manifest and service worker let you install the checklist and keep using it without a connection.

## Privacy and offline use

The app is plain HTML, CSS, and JavaScript with no external libraries, fonts, CDNs, analytics, or network calls beyond loading its own files. Inspection data is kept in `localStorage`, and photos are kept in IndexedDB in the browser you use. Nothing is uploaded anywhere.

Because the data lives in the browser, clearing site data or using private browsing can remove it. Export a JSON backup when an inspection is finished.

## Run locally

No build step or dependencies are required. Serve the folder over HTTP (service workers and ES modules do not run from `file://`):

```bash
git clone https://github.com/coreymcdaniel/property-turnover-checklist.git
cd property-turnover-checklist
python3 -m http.server 8080
```

Then open http://localhost:8080/. Any static file server works.

## Tests

The state logic is covered by Node's built-in test runner (Node 18 or newer):

```bash
node --test
```

The tests cover the default checklist, room and item editing, condition ratings, summary calculations, flagged-item filtering, photo references, JSON export/import round-trips, and import validation.

## Project layout

```
index.html              App shell and forms
styles.css              Screen styles and the @media print report
manifest.webmanifest    Web app manifest (relative paths for GitHub Pages)
sw.js                   Offline service worker
src/state.js            Inspection model, summary, filtering, backup validation
src/storage.js          localStorage document and IndexedDB photo storage
src/sample.js           Sample inspection data
src/app.js              UI rendering and events
icons/                  App icons
tests/                  Unit tests
```

## Customization

- **Default rooms and items:** edit `DEFAULT_TEMPLATE` in `src/state.js`. Each entry has a room `name` and a list of item names.
- **Sample inspection:** edit `SAMPLE_INSPECTION` in `src/sample.js`.
- **Condition labels:** edit `CONDITIONS` in `src/state.js`. Stored values are `good`, `fair`, `repair`, and `na`.
- **Photo size:** change `maxEdge` and `quality` in `downscaleImage` in `src/storage.js`.
- **Colors and spacing:** adjust the custom properties at the top of `styles.css`.
- **Offline cache:** when you change cached files, bump `CACHE_VERSION` in `sw.js` so installed copies pick up the update.

Currency amounts are formatted as US dollars by default.

## Deployment

The repository is served by GitHub Pages from the root of the `main` branch. All asset paths are relative, so the app works from a project subpath such as `/property-turnover-checklist/`.

## Contributing

Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Corey McDaniel · [coreymcdaniel.com](https://coreymcdaniel.com)
