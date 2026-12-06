import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveEnrollmentDocuments, createEnrollmentDrive } from '../../supabase/functions/submit-enrollment/drive-archive.mjs';

test('archive uses the Eastern submission month and reuses folders under the configured root', async () => {
  const established = new Map([['folder:2026', 'existing-year'], ['folder:2026/January', 'existing-january']]);
  const ids = new Map();
  const puts = [];
  let next = 0;
  const drive = {
    async verifyFolder(input) {
      assert.equal(input.id, 'configured-root');
      assert.equal(input.name, 'Confidential Enrollment Records');
    },
    async findFolder(name, parent) {
      if (parent === 'configured-root' && name === '2026') return established.get('folder:2026');
      if (parent === 'existing-year') return established.get('folder:2026/' + name);
    },
    async generateId() { return 'new-' + ++next; },
    async verifyExistingChildFolder() { return false; },
    async ensure(item) { puts.push(item); },
  };
  const claims = new Map();
  const docs = [
    { reference: 'WINTER', object_path: 'winter-ohio', created_at: '2026-02-01T08:00:00Z', submitted: '2026-02-01T04:59:59Z' },
    { reference: 'WINTER', object_path: 'winter-h2h', created_at: '2026-02-01T08:00:00Z', submitted: '2026-02-01T04:59:59Z' },
    { reference: 'SUMMER', object_path: 'summer-ohio', created_at: '2026-07-01T09:00:00Z', submitted: '2026-07-01T03:59:59Z' },
    { reference: 'FUTURE', object_path: 'future-ohio', submitted: '2028-03-15T12:00:00Z' },
  ];
  for (const kind of ['ohio', 'h2h', 'ohio-en', 'h2h-en']) {
    docs.push({ reference: 'SECOND', object_path: 'second-' + kind, submitted: '2026-01-15T12:00:00Z' });
  }
  const finishes = [];
  const input = {
    drive, rootId: 'configured-root', rootName: 'Confidential Enrollment Records', docs,
    reserve: async (key, id) => {
      if (id && !ids.has(key)) ids.set(key, id);
      return ids.get(key);
    },
    finish: async (doc, success) => { finishes.push([doc.object_path, success]); },
    read: async () => new Uint8Array([1]),
    filename: doc => doc.object_path + '.pdf',
    submission: async doc => ({
      submittedAt: doc.submitted, firstName: doc.reference === 'SUMMER' ? '雪' : 'Élodie',
      lastName: doc.reference === 'SUMMER' ? '王' : 'García',
    }),
    claimChildName: async (parent, name, reference) => {
      const key = JSON.stringify([parent, name]);
      if (!claims.has(key)) claims.set(key, reference);
      return claims.get(key);
    },
  };
  await archiveEnrollmentDocuments(input);
  assert.deepEqual(puts.filter(item => !item.bytes).map(({ name }) => name), ['García, Élodie', 'June', '王, 雪', '2028', 'March', 'García, Élodie', 'García, Élodie (SECOND)']);
  assert.equal(ids.get('folder:2026'), 'existing-year');
  assert.equal(ids.get('folder:2026/January'), 'existing-january');
  assert.equal(puts.find(item => item.name === 'García, Élodie').parent, ids.get('folder:2026/January'));
  assert.equal(puts.find(item => item.name === '王, 雪').parent, ids.get('folder:2026/June'));
  assert.deepEqual(finishes, docs.map(doc => [doc.object_path, true]));
  for (const [reference, count] of [['WINTER', 2], ['SECOND', 4]]) {
    const parent = ids.get('folder:application:' + reference);
    assert.equal(puts.filter(item => item.bytes && item.parent === parent).length, count);
  }
  const allocated = next;
  await archiveEnrollmentDocuments(input);
  assert.equal(next, allocated, 'a later sweep retains the previously reserved IDs');
});

test('originals, English counterparts and supporting files share each reserved child folder', async () => {
  const ids = new Map([
    ['folder:2026', 'year'], ['folder:2026/December', 'month'],
    ['folder:application:DIRECT', 'direct'], ['folder:application:TEST', 'test-child'],
  ]);
  const files = new Map();
  const results = [];
  const docs = [
    { reference: 'DIRECT', object_path: 'original-direct' },
    { reference: 'DIRECT', document_id: 'direct-jpeg', mime: 'image/jpeg' },
    { reference: 'TEST', object_path: 'original-ohio' },
    { reference: 'TEST', document_id: 'test-png', mime: 'image/png' },
    { reference: 'TEST', object_path: 'original-h2h' },
    { reference: 'TEST', object_path: 'counterpart-ohio', classification: 'translation' },
    { reference: 'TEST', object_path: 'counterpart-h2h', classification: 'translation' },
    { reference: 'TEST', document_id: 'test-pdf', mime: 'application/pdf' },
  ];
  let next = 0;
  const input = {
    rootId: 'root', docs, verifiedChildCollection: month => month === 'month' ? 'tests' : undefined,
    drive: {
      async verifyFolder() {},
      async findFolder() {},
      async generateId() { return 'new-' + ++next; },
      async verifyExistingChildFolder({ id, month, verifiedCollection }) {
        assert.equal(month, 'month');
        return id === 'direct' || (id === 'test-child' && verifiedCollection === 'tests');
      },
      async ensure(item) {
        if (item.id === 'test-child') throw new Error('Existing child is not directly under month');
        if (files.has(item.id)) assert.deepEqual(files.get(item.id), item);
        files.set(item.id, item);
      },
    },
    reserve: async (key, id) => {
      if (id && !ids.has(key)) ids.set(key, id);
      return ids.get(key);
    },
    claimChildName: async () => 'DIRECT',
    submission: async () => ({ submittedAt: '2026-12-04T12:00:00Z', firstName: 'Same', lastName: 'Name' }),
    read: async () => new Uint8Array([1, 2, 3]),
    filename: doc => doc.object_path ?? doc.document_id,
    verifySupporting: async () => {},
    finish: async (doc, success) => { results.push(success); },
  };
  await archiveEnrollmentDocuments(input);
  assert.deepEqual(results, docs.map(() => true));
  assert.equal(files.get(ids.get('pdf:original-direct')).parent, 'direct');
  for (const doc of docs.filter(d => d.reference === 'TEST' && d.object_path)) {
    assert.equal(files.get(ids.get('pdf:' + doc.object_path)).parent, 'test-child');
  }
  for (const doc of docs.filter(d => d.document_id)) {
    const file = files.get(ids.get('support:' + doc.document_id));
    assert.equal(file.mime, doc.mime);
    assert.equal(files.get(file.parent).parent, ids.get('folder:application:' + doc.reference));
  }
  const reservedCount = next;
  await archiveEnrollmentDocuments(input);
  assert.equal(next, reservedCount);
  assert(results.every(Boolean));
});

test('Drive lookup scopes exact folder matches to the parent and refuses ambiguous matches', async () => {
  const name = "Year's folder";
  const mimeType = 'application/vnd.google-apps.folder';
  const result = { id: 'first', name, mimeType, parents: ['root-id'], trashed: false, shared: false, ownedByMe: true };
  const drive = createEnrollmentDrive('{"client_id":"test","client_secret":"test","refresh_token":"test"}', async url => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'test', expires_in: 3600 });
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/drive/v3/files');
    assert.equal(parsed.searchParams.get('q'), "trashed = false and mimeType = '" + mimeType + "' and name = 'Year\\'s folder' and 'root-id' in parents");
    return parsed.searchParams.has('pageToken')
      ? Response.json({ files: [{ ...result, id: 'duplicate' }] })
      : Response.json({ files: [result], nextPageToken: 'next-page' });
  });
  await assert.rejects(drive.findFolder(name, 'root-id'), /Multiple existing archive folders/);
});

test('Drive uses the accepted JPEG MIME type and rejects unsafe response metadata', async () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  let wrongSharing = true;
  const drive = createEnrollmentDrive('{"client_id":"test","client_secret":"test","refresh_token":"test"}', async (url, init) => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'test', expires_in: 3600 });
    const body = Buffer.from(await init.body.arrayBuffer());
    assert(body.includes(Buffer.from('Content-Type: image/jpeg\r\n\r\n')));
    assert(body.includes(bytes));
    return Response.json({ id: 'jpeg-id', name: 'fixture.jpeg', mimeType: 'image/jpeg', parents: ['parent'],
      trashed: false, ownedByMe: true, shared: wrongSharing, sha256Checksum: 'fixture-hash', size: '4' });
  });
  const file = { id: 'jpeg-id', name: 'fixture.jpeg', parent: 'parent', bytes, sha256: 'fixture-hash', mime: 'image/jpeg' };
  await assert.rejects(drive.ensure(file), /privacy check failed/);
  wrongSharing = false;
  await drive.ensure(file);
});

test('support files reuse the reserved child folder in the private Tests collection only', async () => {
  const base = { mimeType: 'application/vnd.google-apps.folder', trashed: false, ownedByMe: true, shared: false };
  const child = { ...base, id: 'child', name: 'Example, Child', parents: ['tests'] };
  const tests = { ...base, id: 'tests', name: 'Tests', parents: ['december'] };
  const folders = new Map([[child.id, child], [tests.id, tests]]);
  const drive = createEnrollmentDrive('{"client_id":"test","client_secret":"test","refresh_token":"test"}', async url => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'test', expires_in: 3600 });
    const file = folders.get(new URL(url).pathname.split('/').at(-1));
    return file ? Response.json(file) : new Response(null, { status: 404 });
  });
  const chosen = { id: child.id, month: 'december' };
  assert.equal(await drive.verifyExistingChildFolder(chosen), true);
  assert.equal(await drive.verifyExistingChildFolder({ ...chosen, id: 'missing' }), false);
  await assert.rejects(drive.verifyExistingChildFolder({ ...chosen, month: 'november' }));
  child.name = 'Staff renamed this reserved folder';
  assert.equal(await drive.verifyExistingChildFolder(chosen), true);
  tests.name = 'Other';
  await assert.rejects(drive.verifyExistingChildFolder(chosen));
  tests.name = 'Tests';
  tests.shared = true;
  await assert.rejects(drive.verifyExistingChildFolder(chosen));
  await assert.rejects(drive.verifyExistingChildFolder({ ...chosen, verifiedCollection: 'tests' }));
  folders.delete('tests');
  await assert.rejects(drive.verifyExistingChildFolder(chosen));
  await assert.rejects(drive.verifyExistingChildFolder({ ...chosen, verifiedCollection: 'different' }));
  assert.equal(await drive.verifyExistingChildFolder({ ...chosen, verifiedCollection: 'tests' }), true);
});

test('renamed root folders (2026-12-06): the approved and the previous name are accepted for the same ID; any other name is refused', async () => {
  const names = ['Enrollment Records - Confidential', 'Confidential Enrollment Records'];
  let current;
  const drive = createEnrollmentDrive('{"client_id":"test","client_secret":"test","refresh_token":"test"}', async url => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'test', expires_in: 3600 });
    return Response.json({ id: 'root-id', name: current, mimeType: 'application/vnd.google-apps.folder', trashed: false, shared: false, ownedByMe: true });
  });
  for (current of names) await drive.verifyFolder({ id: 'root-id', name: names });
  current = 'Enrollment Records';
  await assert.rejects(drive.verifyFolder({ id: 'root-id', name: names }), /integrity or privacy/);
  current = 'Confidential Enrollment Records';
  await assert.rejects(drive.verifyFolder({ id: 'root-id', name: 'Enrollment Records - Confidential' }), /integrity or privacy/, 'a single required name stays exact');
});
