// The desktop app is theadoc's desktop build (THEADOC_TARGET=desktop), run by
// this shell. Build it in the sibling theadoc checkout and copy it into dist/,
// which the shell serves on its gestalter:// scheme.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const theadoc = fileURLToPath(new URL('../../theadoc/', import.meta.url));
if (!existsSync(theadoc)) throw Error('Check out theadoc next to theadoc-desktop; its desktop build is this app.');
execFileSync('npm', ['run', 'build:desktop'], { cwd: theadoc, stdio: 'inherit' });
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
rmSync(dist, { recursive: true, force: true });
cpSync(new URL('dist-desktop/', `file://${theadoc}`), dist, { recursive: true });
