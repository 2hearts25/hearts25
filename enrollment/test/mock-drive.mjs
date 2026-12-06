import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export async function startDriveMock() {
  let sequence = 0;
  const files = new Map();
  const control = { interruptMime: null, invalidSizeMime: null, failPatch: false, failFolders: 0 };
  const server = createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': Buffer.isBuffer(body) ? 'application/pdf' : 'application/json' });
      res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/token') return send(200, { access_token: 'mock-drive', expires_in: 3600 });
    if (req.headers.authorization !== 'Bearer mock-drive') return send(401, {});
    if (url.pathname.endsWith('/generateIds')) {
      const prefix = url.searchParams.get('type') === 'shortcuts' ? 'mock-shortcut-' : 'mock-';
      return send(200, { ids: [prefix + ++sequence] });
    }
    if (req.method === 'GET' && url.pathname === '/drive/v3/files') {
      const query = url.searchParams.get('q') ?? '';
      const match = /^trashed = false and mimeType = 'application\/vnd\.google-apps\.folder' and name = '((?:\\.|[^'\\])*)' and '((?:\\.|[^'\\])*)' in parents$/.exec(query);
      if (!match) return send(400, { error: 'Unsupported folder query' });
      const [name, parent] = match.slice(1).map(value => value.replace(/\\(.)/g, '$1'));
      return send(200, { files: [...files.values()].map(file => file.metadata).filter(file =>
        file.mimeType === 'application/vnd.google-apps.folder' && file.trashed === false && file.name === name && file.parents?.includes(parent)) });
    }
    if (req.method === 'PATCH') {
      const file = files.get(url.pathname.split('/').at(-1));
      if (!file) return send(404, {});
      if (control.failPatch) { control.failPatch = false; return send(503, {}); }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const patch = chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
      const add = url.searchParams.get('addParents'), remove = url.searchParams.get('removeParents');
      if (add || remove) file.metadata.parents = [...(file.metadata.parents ?? []).filter(id => id !== remove), ...(add ? [add] : [])];
      if (patch.name) file.metadata.name = patch.name;
      return send(200, file.metadata);
    }
    if (req.method === 'GET') {
      const file = files.get(url.pathname.split('/').at(-1));
      if (!file) return send(404, {});
      return send(200, url.searchParams.get('alt') === 'media' ? file.bytes : file.metadata);
    }
    const chunks = [];
    try {
      for await (const chunk of req) chunks.push(chunk);
    } catch (error) {
      if (req.aborted && error.code === 'ECONNRESET') return;
      throw error;
    }
    const body = Buffer.concat(chunks);
    let metadata, bytes;
    if (url.pathname.startsWith('/upload/')) {
      const boundary = req.headers['content-type'].split('boundary=')[1];
      const opening = Buffer.from('\r\n\r\n');
      const divider = Buffer.from('\r\n--' + boundary + '\r\nContent-Type: ');
      const closing = Buffer.from('\r\n--' + boundary + '--\r\n');
      const split = body.indexOf(divider);
      metadata = JSON.parse(body.subarray(body.indexOf(opening) + opening.length, split));
      const contentEnd = body.indexOf(opening, split + divider.length);
      if (body.subarray(split + divider.length, contentEnd).toString() !== metadata.mimeType) return send(400, {});
      bytes = body.subarray(contentEnd + opening.length, body.length - closing.length);
    } else {
      metadata = JSON.parse(body);
    }
    if (metadata.mimeType === 'application/vnd.google-apps.shortcut' && !metadata.id.startsWith('mock-shortcut-')) {
      return send(400, { error: 'Shortcut requires a shortcut ID' });
    }
    if (!bytes && metadata.mimeType === 'application/vnd.google-apps.folder' && control.failFolders > 0) { control.failFolders--; return send(503, {}); }
    if (files.has(metadata.id)) return send(409, {});
    Object.assign(metadata, { ownedByMe: true, shared: false, trashed: false,
      ...(bytes ? { sha256Checksum: createHash('sha256').update(bytes).digest('hex'), size: String(bytes.length) } : {}) });
    files.set(metadata.id, { metadata, bytes });
    if (bytes && control.interruptMime === metadata.mimeType) {
      control.interruptMime = null;
      return send(503, {});
    }
    if (bytes && control.invalidSizeMime === metadata.mimeType) {
      control.invalidSizeMime = null;
      return send(200, { ...metadata, size: String(bytes.length - 1) });
    }
    return send(200, metadata);
  });
  await new Promise(resolve => server.listen(9495, '127.0.0.1', resolve));
  return { files, control, close: () => server.close() };
}
