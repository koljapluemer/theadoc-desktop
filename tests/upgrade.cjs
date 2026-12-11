// Upgrading from a release whose Python backend kept the records: the app
// (theadoc's desktop build) brings them in once. A signed-out workspace in
// learner.sqlite3 becomes the local profile, images included; an account's
// replica manifest and chunks in its SQLite store become the app's, so the
// account's notes show before any other device is online.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createInterface } = require('node:readline');
const { _electron } = require('playwright');
const { StorageClient } = require('../desktop/client.cjs');

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
const python = process.env.GESTALTER_PYTHON || 'python3.14';
const credentials = { name: 'upgrade-proof', password: 'upgrade acceptance password' };

async function main() {
  const serverPath = process.env.OLYMP_TEST_SERVER;
  assert.ok(serverPath, 'Set OLYMP_TEST_SERVER to a built Olymp service.');
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'gestalter-upgrade-'));
  const env = { ...process.env, GESTALTER_PYTHON: python,
    XDG_DATA_HOME: path.join(temp, 'data'), XDG_CONFIG_HOME: path.join(temp, 'config') };
  const server = spawn(serverPath, [], {
    env: { ...process.env, OLYMP_LISTEN: '127.0.0.1:0', OLYMP_SIGNUP: 'open', OLYMP_DATA: path.join(temp, 'service') },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let app;
  const failures = [];
  try {
    const [line] = await once(createInterface({ input: server.stdout }), 'line');
    const origin = 'http://' + /listening on (\S+)/.exec(line)[1];

    // The earlier release's stores, written by its own backend.
    const previous = process.env.XDG_DATA_HOME;
    process.env.XDG_DATA_HOME = env.XDG_DATA_HOME;
    const backend = new StorageClient([python, path.join(__dirname, '..', 'backend', 'service.py')]);
    const localNote = randomUUID();
    try {
      await backend.call('saveNote', [localNote, { title: 'Kept on this computer', text: 'Signed out.' }, true]);
      await backend.call('attachImage', [localNote, 'pixel.png', PNG]);

      // An account whose replica lived in the backend's SQLite: build its state with the SDK.
      const sdk = await import(pathToFileURL(path.join(__dirname, '..', 'dist', 'olymp', 'client.js')));
      const wasm = await fs.readFile(path.join(__dirname, '..', 'dist', 'olymp', 'opaque', 'opaque_bg.wasm'));
      const session = await sdk.signIn(origin, { ...credentials, signup: true, wasm, device: 'earlier release' });
      const scope = JSON.stringify([origin, session.account.id]);
      const account = (method, ...args) => backend.call('account', [scope, method, args]);
      let state;
      const chunks = new Map();
      const replica = new sdk.Replica(session, {
        scope, state: async () => structuredClone(state), save: async next => { state = structuredClone(next); },
        chunk: async id => chunks.get(id), saveChunk: async (id, bytes) => chunks.set(id, bytes.slice()),
        lock: work => work(),
      });
      const accountNote = { kind: 'note', id: randomUUID(), title: 'Kept in the account', text: 'Synced before.' };
      await replica.put(sdk.recordKey(accountNote), accountNote);
      for (const [id, bytes] of chunks) await account('saveChunk', id, Buffer.from(bytes).toString('base64'));
      await account('save', { ...state, academicProjection: true, learningProjection: true }, []);
      await sdk.logout(session);
    } finally {
      process.env.XDG_DATA_HOME = previous;
      backend.child.stdin.end();
      await once(backend.child, 'exit');
    }

    const start = async () => {
      app = await _electron.launch({
        executablePath: require('electron'), args: [path.resolve(__dirname, '..'), '--ozone-platform=x11'],
        chromiumSandbox: process.env.GESTALTER_TEST_SANDBOX !== '0', env: { ...env, OLYMP_ORIGIN: origin }, timeout: 15000,
      });
      const page = await app.firstWindow();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => failures.push(error.message));
      return page;
    };

    // Signed out: the local workspace is there, picture and all.
    let page = await start();
    await page.getByRole('complementary', { name: 'Notes' }).getByText('Kept on this computer').click();
    await page.getByRole('img').first().waitFor();
    assert.equal(await page.evaluate(async () => (await import('/storage.mjs')).records('listNotes'))
      .then(notes => notes.length), 1);

    // Signing in brings the account's replica from the backend's store; no other device is online.
    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByLabel('Login name').fill(credentials.name);
    await page.getByLabel('Password').fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByText('No other device online').waitFor();
    await page.getByRole('link', { name: 'Notes', exact: true }).click();
    const list = page.getByRole('complementary', { name: 'Notes' });
    await list.getByText('Kept in the account').waitFor();
    await list.getByText('Kept on this computer').waitFor();
    assert.deepEqual(failures, []);
    console.log('An earlier release\'s signed-out workspace and account replica came across, images included.');
  } finally {
    await app?.close().catch(() => {});
    server.kill();
    await fs.rm(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
