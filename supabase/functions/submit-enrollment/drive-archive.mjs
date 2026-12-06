import { TYPES } from './file-check.mjs';

const folderMime = 'application/vnd.google-apps.folder';
const pdfMime = 'application/pdf';
const fields = 'id,name,mimeType,parents,trashed,ownedByMe,shared,sha256Checksum,size';
const api = 'https://www.googleapis.com';
const archiveDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'long' });

class ArchiveFolderCheckError extends Error {
  constructor(stage) {
    super('Reserved archive folder could not be verified');
    this.stage = stage;
  }
}

// `name` may be a list of accepted names: management renamed the root folders (2026-12-06); the folder ID stays the identity.
function verifyItem(file, { id, name, parent, mimeType, sha256, size }) {
  if (file.id !== id || (name && !(Array.isArray(name) ? name.includes(file.name) : file.name === name)) || file.mimeType !== mimeType || file.trashed !== false ||
      file.ownedByMe !== true || file.shared !== false ||
      (parent && (file.parents?.length !== 1 || file.parents[0] !== parent)) ||
      (sha256 && file.sha256Checksum !== sha256) ||
      (size !== undefined && file.size !== String(size))) throw new Error('Drive item integrity or privacy check failed');
}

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
  const item = id => call('/drive/v3/files/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent(fields));
  const shortcutMime = 'application/vnd.google-apps.shortcut';
  const shortcutQuery = '?fields=' + encodeURIComponent(fields + ',shortcutDetails');
  function verifyShortcutItem(file, expected) {
    verifyItem(file, { ...expected, mimeType: shortcutMime });
    if (file.shortcutDetails?.targetId !== expected.targetId) throw new Error('Drive shortcut target mismatch');
  }

  return {
    async generateId(type = 'files') {
      if (type !== 'files' && type !== 'shortcuts') throw new Error('Invalid Drive ID type');
      const result = await json(await call('/drive/v3/files/generateIds?count=1&space=drive' + (type === 'shortcuts' ? '&type=shortcuts' : '')));
      const id = result.ids?.[0];
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Invalid Drive ID');
      return id;
    },
    async verifyFolder({ id, name, parent, allowMissing = false }) {
      const response = await item(id);
      if (allowMissing && response.status === 404) { await response.body?.cancel(); return false; }
      const file = await json(response);
      verifyItem(file, { id, name, parent, mimeType: folderMime });
      return true;
    },
    async verifyPrivateRoot({ id, name, owner }) {
      const file = await json(await call('/drive/v3/files/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent(fields + ',owners(emailAddress),webViewLink')));
      verifyItem(file, { id, name, mimeType: folderMime });
      if (file.owners?.length !== 1 || file.owners[0].emailAddress !== owner || file.parents?.length !== 1) {
        throw new Error('Drive root ownership or placement check failed');
      }
      const query = new URLSearchParams({ q: "'root' in parents and trashed = false and name = '" + name + "'", fields: 'nextPageToken,files(id)' });
      for (;;) {
        const page = await json(await call('/drive/v3/files?' + query));
        if (page.files?.some(candidate => candidate.id === id)) return file.webViewLink;
        if (!page.nextPageToken) throw new Error('Drive folder is outside My Drive root');
        query.set('pageToken', page.nextPageToken);
      }
    },
    async verifyExistingChildFolder({ id, month, verifiedCollection }) {
      const response = await item(id);
      if (response.status === 404) {
        await response.body?.cancel();
        return false;
      }
      let child;
      try {
        child = await json(response);
        // The existing reservation identifies the application even if staff edited its display name.
        verifyItem(child, { id, mimeType: folderMime });
        if (child.parents?.length !== 1) throw new Error('Unexpected enrollment folder placement');
      } catch {
        throw new ArchiveFolderCheckError('child-folder-metadata');
      }
      const [parent] = child.parents;
      if (parent !== month) {
        const collectionResponse = await item(parent);
        if (collectionResponse.status === 404 && parent === verifiedCollection) {
          // drive.file can see the child it created without access to its manually created parent.
          // Only a separately verified collection bound to this exact archive and month can qualify.
          await collectionResponse.body?.cancel();
          return true;
        }
        try {
          const collection = await json(collectionResponse);
          verifyItem(collection, { id: parent, name: 'Tests', parent: month, mimeType: folderMime });
        } catch {
          throw new ArchiveFolderCheckError('collection-metadata');
        }
      }
      return true;
    },
    // Parent IDs of an owner-only, unshared folder this credential can see (used to keep synthetic tests in the Tests collection).
    async folderParents(id) {
      const file = await json(await item(id));
      verifyItem(file, { id, mimeType: folderMime });
      return file.parents ?? [];
    },
    // Restricted shortcut (child master record -> original enrollment folder). A shortcut grants no access of its own: the
    // target keeps its owner-only permissions. Reserved IDs make retries return the same shortcut.
    async verifyShortcut(expected) {
      const response = await call('/drive/v3/files/' + encodeURIComponent(expected.id) + shortcutQuery);
      if (response.status === 404) { await response.body?.cancel(); return false; }
      verifyShortcutItem(await json(response), expected);
      return true;
    },
    async ensureShortcut(expected) {
      const { id, name, parent, targetId } = expected;
      const metadata = JSON.stringify({ id, name, mimeType: shortcutMime, parents: [parent], shortcutDetails: { targetId } });
      const response = await call('/drive/v3/files' + shortcutQuery, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: metadata });
      let file;
      if (response.status === 409) { await response.body?.cancel(); file = await json(await call('/drive/v3/files/' + encodeURIComponent(id) + shortcutQuery)); }
      else file = await json(response);
      verifyShortcutItem(file, expected);
    },
    // Moves an app-created item to a new parent (status changes, reconciliation), optionally renaming it. Never copies.
    async move({ id, from, to, name, folder = false, allowMissing = false }) {
      const response = await item(id);
      if (allowMissing && response.status === 404) { await response.body?.cancel(); return false; }
      const current = await json(response);
      const mimeType = folder ? folderMime : current.mimeType;
      verifyItem(current, { id, mimeType });
      if (current.parents?.length !== 1) throw new Error('Unexpected Drive item placement');
      if (current.parents[0] === to && (!name || current.name === name)) return true;
      const params = new URLSearchParams({ fields });
      if (current.parents?.[0] !== to) { params.set('addParents', to); if (from ?? current.parents?.[0]) params.set('removeParents', from ?? current.parents[0]); }
      const file = await json(await call('/drive/v3/files/' + encodeURIComponent(id) + '?' + params, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(name ? { name } : {}) }));
      verifyItem(file, { id, parent: to, mimeType, ...(name ? { name } : {}) });
      return true;
    },
    async findFolder(name, parent) {
      const quote = value => "'" + value.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'";
      const query = new URLSearchParams({
        q: "trashed = false and mimeType = '" + folderMime + "' and name = " + quote(name) + " and " + quote(parent) + " in parents",
        fields: 'nextPageToken,files(' + fields + ')', pageSize: '100',
      });
      let match;
      do {
        const { files, nextPageToken } = await json(await call('/drive/v3/files?' + query));
        if (!Array.isArray(files)) throw new Error('Invalid Drive folder list');
        for (const file of files) {
          if (match) throw new Error('Multiple existing archive folders match');
          if (typeof file.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(file.id)) throw new Error('Invalid Drive folder ID');
          verifyItem(file, { id: file.id, name, parent, mimeType: folderMime });
          match = file.id;
        }
        if (nextPageToken) query.set('pageToken', nextPageToken);
        else query.delete('pageToken');
      } while (query.has('pageToken'));
      return match;
    },
    async ensure({ id, name, parent, bytes, sha256, mime }) {
      const mimeType = bytes ? mime ?? pdfMime : folderMime;
      if (bytes && !Object.hasOwn(TYPES, mimeType)) throw new Error('Unsupported archive MIME type');
      const metadata = JSON.stringify({ id, name, mimeType, ...(parent ? { parents: [parent] } : {}) });
      const query = '?fields=' + encodeURIComponent(fields);
      const boundary = crypto.randomUUID();
      const response = bytes
        ? await call('/upload/drive/v3/files' + query + '&uploadType=multipart', {
          method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
          body: new Blob(['--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
            metadata, '\r\n--' + boundary + '\r\nContent-Type: ' + mimeType + '\r\n\r\n',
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
      verifyItem(file, { id, name, parent, mimeType, sha256, size: bytes?.length });
    },
  };
}

export async function archiveEnrollmentDocuments({ drive, rootId, rootName, docs, reserve, finish, read, filename, submission, claimChildName, verifySupporting, verifiedChildCollection, reportSupportFailure }) {
  const folders = new Map();
  async function stableId(key) {
    return await reserve(key, null) ?? await reserve(key, await drive.generateId());
  }
  async function folder(path, name, parent) {
    if (folders.has(path)) return folders.get(path);
    const key = 'folder:' + path;
    let id = await reserve(key, null);
    if (!id) {
      const existing = await drive.findFolder(name, parent);
      id = await reserve(key, existing ?? await drive.generateId());
      if (id === existing) {
        folders.set(path, id);
        return id;
      }
    }
    await drive.ensure({ id, name, parent });
    folders.set(path, id);
    return id;
  }

  let rootVerified = false;
  for (const doc of docs) {
    let phase = 'source';
    try {
      const { submittedAt: submitted, firstName, lastName } = await submission(doc);
      const bytes = await read(doc);
      const fileName = await filename(doc);
      if (typeof firstName !== "string" || !firstName.trim() || typeof lastName !== "string" || !lastName.trim()) {
        throw new Error("Invalid original child name");
      }
      if (typeof submitted !== 'string' || !Number.isFinite(Date.parse(submitted))) throw new Error('Invalid original submission date');
      const parts = archiveDate.formatToParts(new Date(submitted));
      const year = parts.find(part => part.type === 'year').value;
      const month = parts.find(part => part.type === 'month').value;
      phase = 'archive-root';
      if (!rootVerified) {
        await drive.verifyFolder({ id: rootId, name: rootName, parent: undefined });
        rootVerified = true;
      }
      const yearFolder = await folder(year, year, rootId);
      const monthFolder = await folder(year + '/' + month, month, yearFolder);
      const childName = lastName + ', ' + firstName;
      const owner = await claimChildName(monthFolder, childName, doc.reference);
      const name = owner === doc.reference ? childName : childName + ' (' + doc.reference + ')';
      // A child folder belongs to one application, even when names are identical.
      const applicationKey = 'folder:application:' + doc.reference;
      const parent = await stableId(applicationKey);
      const supporting = Boolean(doc.document_id);
      if (!folders.has(applicationKey)) {
        // Existing test enrollments may already be filed in the month's owner-only Tests collection.
        // Keep every document under the same reserved child ID.
        phase = 'child-folder';
        if (!await drive.verifyExistingChildFolder({
          id: parent, month: monthFolder, verifiedCollection: verifiedChildCollection?.(monthFolder),
        })) {
          await drive.ensure({ id: parent, name, parent: monthFolder });
        }
        folders.set(applicationKey, parent);
      }
      phase = 'supporting-folder';
      const destination = supporting ? await folder('application:' + doc.reference + '/supporting', 'Supporting Documents', parent) : parent;
      const id = await stableId(supporting ? 'support:' + doc.document_id : 'pdf:' + doc.object_path);
      if (supporting) await verifySupporting(doc);
      phase = 'upload-verification';
      await drive.ensure({ id, name: fileName, parent: destination, bytes, sha256: doc.sha256, mime: doc.mime });
      phase = 'receipt';
      await finish(doc, true);
    } catch (error) {
      if (doc.document_id) reportSupportFailure?.(error instanceof ArchiveFolderCheckError ? error.stage : phase);
      await finish(doc, false).catch(() => {});
    }
  }
}
