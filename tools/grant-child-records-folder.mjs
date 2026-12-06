// One-time, folder-specific Google Drive authorization for "Child Records - Confidential".
//
// The website's Drive credential uses the narrow drive.file scope: the app can only open files it created or files the
// owner explicitly hands to it. This tool lets the owner hand over exactly ONE folder with the Google Picker. It does not
// widen the scope, change sharing, store any token or create anything in Drive.
//
// Usage (on the owner's computer, signed in to Google as the folder owner):
//   node tools/grant-child-records-folder.mjs <credential-directory> <picker-api-key> <cloud-project-number>
// <credential-directory> is the same folder used for tools/authorize-enrollment-drive.mjs (OAuth client JSON).
// Then open http://localhost:8080/ and follow the page.
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const FOLDER_ID = '1VbODS5CPxQhHqgi_2zR6JuQ1I2bdfFK0';
const FOLDER_NAME = 'Child Records - Confidential';
const [directory, apiKey, appId] = process.argv.slice(2);
if (!directory || !apiKey || !/^\d{6,}$/.test(appId ?? '')) {
  throw new Error('Usage: node tools/grant-child-records-folder.mjs <credential-directory> <picker-api-key> <cloud-project-number>');
}
const clients = [];
for (const name of await readdir(directory)) {
  if (!name.endsWith('.json')) continue;
  let parsed;
  try { parsed = JSON.parse(await readFile(join(directory, name), 'utf8')); } catch { continue; }
  const client = parsed.web ?? parsed.installed;
  if (client?.redirect_uris?.includes('http://localhost:8080/oauth2callback') && client.client_id) clients.push(client);
}
if (clients.length !== 1) throw new Error('Expected the one OAuth client used by the website Drive archive');
const clientId = clients[0].client_id;
const js = value => JSON.stringify(value).replace(/</g, '\\u003c');

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<title>Grant website access to ${FOLDER_NAME}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem}button{font:inherit;padding:.6rem 1rem}
#out{margin-top:1.5rem;padding:1rem;border-radius:.5rem;background:#f3f3f3}.ok{background:#e6f4ea!important}.bad{background:#fdecea!important}</style>
<script src="https://accounts.google.com/gsi/client"></script><script src="https://apis.google.com/js/api.js"></script></head><body>
<h1>Grant the website access to one folder</h1>
<ol><li>Click <b>Choose folder</b> and sign in as <b>tohearts25@gmail.com</b>.</li>
<li>Accept the request to see and manage Google Drive files <i>you use with this app</i> (the narrow permission the website already has).</li>
<li>In the picker, select <b>${FOLDER_NAME}</b> and click <b>Select</b>.</li></ol>
<p>Nothing is shared, moved or created. Only this folder becomes visible to the website's existing Drive connection.</p>
<button id="go">Choose folder</button><div id="out">Waiting.</div>
<script>
const CLIENT_ID = ${js(clientId)}, API_KEY = ${js(apiKey)}, APP_ID = ${js(appId)}, FOLDER_ID = ${js(FOLDER_ID)};
const out = (text, cls) => { const o = document.getElementById('out'); o.textContent = text; o.className = cls || ''; };
let pickerReady = false; gapi.load('picker', () => { pickerReady = true; });
document.getElementById('go').onclick = () => {
  if (!pickerReady) return out('Google Picker is still loading. Try again in a moment.');
  google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file', prompt: 'consent',
    callback: (t) => {
      if (!t || !t.access_token) return out('Sign-in was not completed.', 'bad');
      const view = new google.picker.DocsView(google.picker.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setFileIds(FOLDER_ID);
      new google.picker.PickerBuilder().setAppId(APP_ID).setOAuthToken(t.access_token).setDeveloperKey(API_KEY).addView(view)
        .setTitle('Select ' + ${js(FOLDER_NAME)}).setCallback((data) => {
          if (data.action !== google.picker.Action.PICKED) return;
          const picked = data.docs && data.docs[0];
          if (!picked || picked.id !== FOLDER_ID) return out('That is not the Child Records folder. Nothing was granted for it; choose ' + ${js(FOLDER_NAME)} + '.', 'bad');
          // Do NOT revoke the token: revoking removes every grant this app holds for the account, including the website's.
          out('Done. The website can now use "' + ${js(FOLDER_NAME)} + '" (folder ID ' + FOLDER_ID + '). You can close this page and stop the tool (Ctrl+C).', 'ok');
        }).build().setVisible(true);
    } }).requestAccessToken();
};
</script></body></html>`;

createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  } else res.writeHead(404).end();
}).listen(8080, 'localhost', () => console.log('Open http://localhost:8080/ (signed in as the folder owner). Press Ctrl+C when finished.'));
