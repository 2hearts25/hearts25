const folderMime = 'application/vnd.google-apps.folder';
const pdfMime = 'application/pdf';
const fields = 'id,name,mimeType,parents,trashed,ownedByMe,shared,sha256Checksum';
const api = 'https://www.googleapis.com';

export function createEnrollmentDrive(credentialsJson, request = fetch) {
  let token;
  let refreshing;
  async function refresh() {
    const { client_id, client_secret, refresh_token } = JSON.parse(credentialsJson);
    if (!client_id || !client_secret || !refresh_token) throw new Error('Drive credentials unavailable');
    const response = await request('https://oauth2.googleapis.com/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: 'refresh_token' }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Drive OAuth refresh failed');
    }
    const data = await response.json();
    if (!data.access_token || !Number.isFinite(data.expires_in)) throw new Error('Invalid Drive access token response');
    return { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  }

  async function call(path, init = {}) {
    if (!token || token.expires <= Date.now() + 60000) {
      refreshing ??= refresh().finally(() => { refreshing = undefined; });
      token = await refreshing;
    }
    const access = token;
    const response = await request(api + path, {
      ...init, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { ...init.headers, Authorization: 'Bearer ' + access.value },
    });
    if (response.status === 401 && token === access) token = undefined;
    return response;
  }

  async function json(response) {
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Drive request failed (' + response.status + ')');
    }
    return response.json();
  }

  return {
    async generateId() {
      const result = await json(await call('/drive/v3/files/generateIds?count=1&space=drive'));
      const id = result.ids?.[0];
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Invalid Drive ID');
      return id;
    },
    async ensure({ id, name, parent, bytes, sha256 }) {
      const mimeType = bytes ? pdfMime : folderMime;
      const metadata = JSON.stringify({ id, name, mimeType, ...(parent ? { parents: [parent] } : {}) });
      const query = '?fields=' + encodeURIComponent(fields);
      const boundary = crypto.randomUUID();
      const response = bytes
        ? await call('/upload/drive/v3/files' + query + '&uploadType=multipart', {
          method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
          body: new Blob(['--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
            metadata, '\r\n--' + boundary + '\r\nContent-Type: application/pdf\r\n\r\n',
            bytes, '\r\n--' + boundary + '--\r\n']),
        })
        : await call('/drive/v3/files' + query, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: metadata,
        });
      let file;
      if (response.status === 409) {
        await response.body?.cancel();
        file = await json(await call('/drive/v3/files/' + encodeURIComponent(id) + query));
      } else {
        file = await json(response);
      }
      if (file.id !== id || file.name !== name || file.mimeType !== mimeType || file.trashed !== false ||
          file.ownedByMe !== true || file.shared !== false ||
          (parent && (file.parents?.length !== 1 || file.parents[0] !== parent)) ||
          (bytes && file.sha256Checksum !== sha256)) throw new Error('Drive item integrity or privacy check failed');
    },
  };
}

export async function archiveEnrollmentDocuments({ drive, archive, docs, reserve, finish, read, filename }) {
  const folders = new Map();
  async function stableId(key) {
    return await reserve(key, null) ?? await reserve(key, await drive.generateId());
  }
  async function folder(path, name, parent) {
    if (folders.has(path)) return folders.get(path);
    const id = await stableId('folder:' + path);
    await drive.ensure({ id, name, parent });
    folders.set(path, id);
    return id;
  }

  for (const doc of docs) {
    try {
      const bytes = await read(doc);
      const date = new Date(doc.created_at);
      const year = String(date.getUTCFullYear());
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      const root = await folder('/', archive, undefined);
      const yearFolder = await folder(year, year, root);
      const monthFolder = await folder(year + '/' + month, month, yearFolder);
      const parent = await folder(year + '/' + month + '/' + doc.reference, doc.reference, monthFolder);
      const id = await stableId('pdf:' + doc.object_path);
      await drive.ensure({ id, name: filename(doc), parent, bytes, sha256: doc.sha256 });
      await finish(doc, true);
    } catch {
      await finish(doc, false).catch(() => {});
    }
  }
}
