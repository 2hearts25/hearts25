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
  assert.equal(await drive.verifyExistingSupportChild(chosen), true);
  assert.equal(await drive.verifyExistingSupportChild({ ...chosen, id: 'missing' }), false);
  await assert.rejects(drive.verifyExistingSupportChild({ ...chosen, month: 'november' }));
  child.name = 'Staff renamed this reserved folder';
  assert.equal(await drive.verifyExistingSupportChild(chosen), true);
  tests.name = 'Other';
  await assert.rejects(drive.verifyExistingSupportChild(chosen));
  tests.name = 'Tests';
  tests.shared = true;
  await assert.rejects(drive.verifyExistingSupportChild(chosen));
  await assert.rejects(drive.verifyExistingSupportChild({ ...chosen, verifiedCollection: 'tests' }));
  folders.delete('tests');
  await assert.rejects(drive.verifyExistingSupportChild(chosen));
  await assert.rejects(drive.verifyExistingSupportChild({ ...chosen, verifiedCollection: 'different' }));
  assert.equal(await drive.verifyExistingSupportChild({ ...chosen, verifiedCollection: 'tests' }), true);
});
