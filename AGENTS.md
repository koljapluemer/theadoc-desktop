
# theadoc-desktop

The desktop host for the theadoc app. The app itself (every page and view) lives in theadoc's `src/app` and is built there with `THEADOC_TARGET=desktop`; `npm run build` builds it in the sibling theadoc checkout and copies it into `dist/`. This repository holds no UI and `npm run lint` fails if `src/`, `index.html` or a Vite config come back.

## What lives here

- `desktop/`: the Electron shell. It serves `dist/` on `gestalter://app` with a strict CSP, proxies `/v1` to Olymp, and exposes `window.gestalter` (theadoc's `src/hosts/desktop/` uses it).
- `backend/`: Python for what a browser can't do: reading an inbox folder, saving BibTeX files, the plain-file mirror (`mirror.py`), and handing earlier releases' SQLite data to the app once (`exportLocal`, the account store's `state`/`chunk`). Records themselves are kept by the app (theadoc's `src/app/entities/records`).
- Tests: `tests/*.py` (backend), `tests/workflows.cjs`, `sources.cjs`, `mirror.cjs`, `upgrade.cjs` (Electron end to end; set `OLYMP_TEST_SERVER`), `package*.cjs` (packaged builds).

## Shared formats

- `vendor/thia-gestalts` holds theadoc-core's record schemas. Refresh it with `scripts/vendor-gestalts.sh [commit]` and never edit it by hand. Records written to Olymp must conform to it; the tests check this.

## Git

- Always commit cleanly to main. Never create feature branches or leave branches lying around.
