# Contributing

Thanks for your interest in improving the Property Turnover Checklist. Bug reports, accessibility fixes, documentation improvements, and well-scoped features are all welcome.

## Before you start

- Search existing issues to see whether the topic is already being discussed.
- For larger changes, open an issue first so the approach can be agreed on before you spend time on it.
- Please keep inspection data local. Changes should not add accounts, servers, analytics, trackers, or third-party CDNs.

## Development setup

1. Fork the repository and clone your fork.
2. Serve the folder with any static server, for example:

   ```bash
   python3 -m http.server 8080
   ```

3. Open http://localhost:8080/ in your browser.

There is no build step and there are no runtime dependencies.

## Making changes

- Keep the logic that does not need the DOM in `src/state.js` so it can be unit tested.
- Add or update tests in `tests/` for changes to checklist state, summaries, filtering, or backups.
- Run the tests before opening a pull request:

  ```bash
  node --test
  ```

- Check the app on a narrow (phone) viewport and a desktop viewport, and check the printed report with *Print / Save as PDF*.
- Keep keyboard access, visible focus styles, labels, and color contrast in good shape.
- If you change files cached by the service worker, bump `CACHE_VERSION` in `sw.js`.
- Do not commit real tenant names, addresses, photos, or other personal information. Use fictional sample data.

## Pull requests

- Keep each pull request focused on one change.
- Describe what changed and how you tested it.
- Link related issues.

By contributing, you agree that your contributions are licensed under the MIT License.
