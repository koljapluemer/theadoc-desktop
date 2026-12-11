// This repository is the desktop shell only: the app's pages live in theadoc
// (src/app there). Fail if UI source comes back here.
import { existsSync } from 'node:fs';

for (const path of ['src', 'index.html', 'vite.config.mjs']) {
  if (existsSync(new URL(`../${path}`, import.meta.url))) {
    throw Error(`${path} belongs in theadoc: the desktop app's pages live in theadoc's src/app.`);
  }
}
