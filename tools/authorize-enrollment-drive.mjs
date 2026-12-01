import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2];
if (!directory) throw new Error('Credential directory required');
const redirect = 'http://localhost:8080/oauth2callback';
const output = join(directory, 'h2h-drive-refresh.json');
const clients = [];
for (const name of await readdir(directory)) {
  if (!name.endsWith('.json')) continue;
  let parsed;
  try { parsed = JSON.parse(await readFile(join(directory, name), 'utf8')); } catch { continue; }
  const client = parsed.web ?? parsed.installed;
  if (client?.redirect_uris?.includes(redirect) && client.client_id && client.client_secret) clients.push(client);
}
if (clients.length !== 1) throw new Error('Expected one OAuth client configured for the loopback callback');
const client = clients[0];
try {
  await readFile(output);
  throw new Error('Refresh credential already exists');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const state = randomBytes(32).toString('base64url');
const verifier = randomBytes(32).toString('base64url');
const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
auth.search = new URLSearchParams({
  client_id: client.client_id, redirect_uri: redirect, response_type: 'code',
  scope: 'https://www.googleapis.com/auth/drive.file', access_type: 'offline', prompt: 'consent',
  state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
});
let exchanging = false;
function handle(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const url = new URL(req.url, redirect);
  if (url.pathname === '/' && req.method === 'GET') {
    res.writeHead(302, { Location: auth.href }).end();
    return;
  }
  if (url.pathname !== '/oauth2callback' || req.method !== 'GET' || url.searchParams.get('state') !== state) {
    res.writeHead(400).end('Invalid OAuth callback. Open http://localhost:8080/ to start.');
    return;
  }
  const code = url.searchParams.get('code');
  if (!code || exchanging) {
    res.writeHead(400).end('Authorization was not completed.');
    return;
  }
  exchanging = true;
  void (async () => {
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        body: new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret,
          code, redirect_uri: redirect, code_verifier: verifier, grant_type: 'authorization_code' }),
      });
      if (!response.ok) throw new Error('OAuth token exchange failed');
      const token = await response.json();
      if (!token.refresh_token || token.scope !== 'https://www.googleapis.com/auth/drive.file') throw new Error('Expected an offline drive.file grant');
      await writeFile(output, JSON.stringify({ client_id: client.client_id, client_secret: client.client_secret,
        refresh_token: token.refresh_token }), { flag: 'wx', mode: 0o600 });
      res.end('Drive authorization saved. You may close this tab.');
      console.log('Drive authorization saved in the credential directory.');
      for (const server of servers) server.close();
    } catch {
      exchanging = false;
      res.writeHead(502).end('Authorization could not be saved. Restart from http://localhost:8080/.');
      console.error('Drive authorization could not be saved.');
    }
  })();
}
const servers = ['127.0.0.1', '::1'].map(host => createServer(handle).listen(8080, host));
console.log('Management: open http://localhost:8080/ and authorize the Drive archive.');
