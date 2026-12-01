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
  const docs = [
    { reference: 'WINTER', object_path: 'winter-ohio', created_at: '2026-02-01T08:00:00Z', submitted: '2026-02-01T04:59:59Z' },
    { reference: 'WINTER', object_path: 'winter-h2h', created_at: '2026-02-01T08:00:00Z', submitted: '2026-02-01T04:59:59Z' },
    { reference: 'SUMMER', object_path: 'summer-ohio', created_at: '2026-07-01T09:00:00Z', submitted: '2026-07-01T03:59:59Z' },
    { reference: 'FUTURE', object_path: 'future-ohio', submitted: '2028-03-15T12:00:00Z' },
  ];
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
    submittedAt: async doc => doc.submitted,
  };
  await archiveEnrollmentDocuments(input);
  assert.deepEqual(puts.filter(item => !item.bytes).map(({ name }) => name), ['WINTER', 'June', 'SUMMER', '2028', 'March', 'FUTURE']);
  assert.equal(ids.get('folder:2026'), 'existing-year');
  assert.equal(ids.get('folder:2026/January'), 'existing-january');
  assert.equal(puts.find(item => item.name === 'WINTER').parent, ids.get('folder:2026/January'));
  assert.equal(puts.find(item => item.name === 'SUMMER').parent, ids.get('folder:2026/June'));
  assert.deepEqual(finishes, docs.map(doc => [doc.object_path, true]));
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
