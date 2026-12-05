import assert from 'node:assert/strict';
import { MAX_FILE_BYTES } from '../file-check.mjs';

export async function checkSupportingArchive({ db, drive, mock, edge, until, pass, supportFixtures, pdfReceipts }) {
  const sweep = async () => {
    const response = await fetch(edge + '/sweep', { method: 'POST', body: '{}' });
    assert.equal(response.status, 202);
  };
  const documents = (await db.query(`select d.*, a.reference from website_private.enrollment_documents d
    join website_private.enrollment_applications a on a.id=d.application_id order by a.created_at,d.id`)).rows;
  assert.equal(documents.length, 5);
  assert(documents.every(d => d.scan_status === 'structure_checked' && d.review_status === 'unreviewed'));
  const due = async () => (await db.query("select public.enrollment_drive_due_p2('mock-root','2020-01-01',2) as items")).rows[0].items;
  assert.deepEqual(await due(), []);
  const supportFolders = () => [...drive.files.values()].filter(f => f.metadata.name === 'Supporting Documents');
  assert.equal(supportFolders().length, 0);

  const image = documents.find(d => d.mime === 'image/png');
  assert.equal(image.bytes, MAX_FILE_BYTES);
  const childId = (await db.query('select drive_id from website_private.enrollment_drive_items where item_key=$1',
    ['folder:application:' + image.reference])).rows[0].drive_id;
  const child = drive.files.get(childId);
  const [month] = child.metadata.parents;
  drive.files.set('existing-tests', { metadata: { id: 'existing-tests', name: 'Tests', parents: [month],
    mimeType: 'application/vnd.google-apps.folder', ownedByMe: true, shared: false, trashed: false } });
  child.metadata.parents = ['existing-tests'];
  await db.query('delete from website_private.enrollment_drive_failures where object_path=$1', ['support:' + image.id]);
  assert.equal((await due())[0].document_id, image.id);
  await assert.rejects(db.transaction(async tx => {
    await tx.exec('set local role anon');
    await tx.query("select public.enrollment_drive_due_p2('mock-root','2020-01-01',2)");
  }), /permission denied/);
  const crossChild = await db.query('select public.enrollment_drive_support_current_p2($1,$2,$3) as allowed', [
    image.id, documents.find(d => d.application_id !== image.application_id).application_id, image.sha256,
  ]);
  assert.equal(crossChild.rows[0].allowed, false);

  const key = 'enrollment-documents/' + image.object_path;
  const original = mock.storage.get(key);
  const damaged = Buffer.from(original);
  damaged[damaged.length - 1] ^= 1;
  mock.storage.set(key, damaged);
  const failure = async d => (await db.query("select attempts from website_private.enrollment_drive_failures where archive='mock-root' and object_path=$1", ['support:' + d.id])).rows[0];
  const receipt = async d => (await db.query("select drive_id, uploaded_at from website_private.enrollment_drive_items where archive='mock-root' and item_key=$1", ['support:' + d.id])).rows[0];
  const retry = d => db.query('update website_private.enrollment_drive_failures set retry_at=now() where object_path=$1', ['support:' + d.id]);
  await sweep();
  assert.equal((await until(() => failure(image), 'integrity failure entered retry queue')).attempts, 1);
  assert.equal(await receipt(image), undefined);
  assert.deepEqual(await due(), [], 'active retry backoff holds the file');
  assert.equal(supportFolders().length, 0);

  mock.storage.set(key, original);
  drive.control.interruptMime = 'image/png';
  await retry(image);
  await sweep();
  await until(async () => (await failure(image))?.attempts === 2, 'interrupted transfer remains unreceipted');
  const reserved = await receipt(image);
  assert.equal(reserved.uploaded_at, null);
  assert(drive.files.has(reserved.drive_id));
  await retry(image);
  await sweep();
  await until(async () => (await receipt(image))?.uploaded_at, 'retry verifies the previously created image');
  assert.equal((await receipt(image)).drive_id, reserved.drive_id);
  assert.equal(await failure(image), undefined);

  const otherFiles = documents.filter(d => d.id !== image.id);
  for (const d of otherFiles) {
    await db.query('delete from website_private.enrollment_drive_failures where object_path=$1', ['support:' + d.id]);
  }
  drive.control.invalidSizeMime = 'application/pdf';
  const failedPdf = await until(async () => {
    for (const d of otherFiles) if (await failure(d)) return d;
    await sweep();
  }, 'incorrect destination size prevented a receipt');
  assert.equal((await receipt(failedPdf)).uploaded_at, null);
  await retry(failedPdf);
  await until(async () => {
    await sweep();
    const receipts = await Promise.all(documents.map(receipt));
    return receipts.every(row => row?.uploaded_at) && receipts;
  }, 'all supporting documents have verified receipts');
  const snapshot = drive.files.size;
  await sweep();
  await sweep();
  assert.deepEqual(await due(), []);
  assert.equal(drive.files.size, snapshot);

  for (const d of documents) {
    const item = drive.files.get((await receipt(d)).drive_id);
    const source = supportFixtures.get(d.sha256);
    const folder = drive.files.get(item.metadata.parents[0]);
    const applicationFolder = (await db.query('select drive_id from website_private.enrollment_drive_items where item_key=$1', ['folder:application:' + d.reference])).rows[0].drive_id;
    assert.equal(folder.metadata.name, 'Supporting Documents');
    assert.deepEqual(folder.metadata.parents, [applicationFolder]);
    assert.equal(folder.metadata.shared, false);
    assert.equal(item.metadata.ownedByMe, true);
    assert.equal(item.metadata.shared, false);
    assert.equal(item.metadata.mimeType, source.mimeType);
    assert.equal(item.metadata.sha256Checksum, d.sha256);
    assert.deepEqual(item.bytes, source.buffer);
    assert.equal(item.metadata.name, source.name.replace(/(\.[^.]+)$/, ' (' + d.id + ')$1'));
  }
  assert.equal(supportFolders().length, 3);
  assert.deepEqual(child.metadata.parents, ['existing-tests']);
  assert.equal(new Set(documents.map(d => d.application_id)).size, 3);
  const existing = (await db.query("select * from website_private.enrollment_drive_items where item_key like 'pdf:%' and uploaded_at is not null")).rows;
  assert.deepEqual(existing.map(row => row.drive_id).sort(), pdfReceipts.map(row => row.drive_id).sort());
  const reviewMetadata = await db.query(`select scan_status, review_status, reviewed_at, reviewed_by
    from website_private.enrollment_documents where application_id is not null order by id`);
  assert.deepEqual(reviewMetadata.rows, documents.map(() => ({
    scan_status: 'structure_checked', review_status: 'unreviewed', reviewed_at: null, reviewed_by: null,
  })));
  await checkEligibility(db, documents, pdfReceipts);
  pass('automatic unreviewed supporting archive, unchanged review status, sibling isolation, identical filenames, exact 10 MiB bytes, private Drive, retry, and historical PDF receipts');
}

async function checkEligibility(db, documents, pdfReceipts) {
  const [original] = documents;
  const { rows: [legacy] } = await db.query(`update website_private.enrollment_applications
    set form_version='1.3.0-E2' where id=$1 returning id`, [original.application_id]);
  await db.query('update website_private.enrollment_drive_items set uploaded_at=null where item_key=$1', ['support:' + original.id]);
  await db.query('update website_private.enrollment_drive_items set uploaded_at=null where item_key=$1', [pdfReceipts[0].item_key]);
  const variants = [
    ['abandoned', 'released', 'accepted'], ['removed', 'released', 'accepted'],
    ['replaced', 'released', 'accepted'], ['rejected', 'blocked', 'rejected'],
    ['stored', 'quarantined', 'unreviewed'], ['stored', 'released', 'rejected'],
    ['stored', 'blocked', 'unreviewed'],
  ];
  for (const [status, scan, review] of variants) {
    await db.query(`with fixture as (select gen_random_uuid() as id)
      insert into website_private.enrollment_documents
        (id, session_id, application_id, category, status, scan_status, review_status, object_path,
         mime, bytes, sha256, filename_enc, stored_at, reviewed_at, reviewed_by)
      select f.id, d.session_id, d.application_id, d.category, $2, $3, $4,
        'sessions/' || d.session_id || '/' || f.id, d.mime, d.bytes, d.sha256, d.filename_enc,
        d.stored_at, d.reviewed_at, d.reviewed_by
      from website_private.enrollment_documents d cross join fixture f where d.id=$1`, [original.id, status, scan, review]);
  }
  const { rows: [{ items }] } = await db.query("select public.enrollment_drive_due_p2('mock-root','2020-01-01',2) as items");
  assert.equal(items.length, 2);
  assert(!items[0].document_id && items[0].object_path === pdfReceipts[0].item_key.slice(4));
  assert.equal(items[1].document_id, original.id);
  assert.equal(items[1].application_id, legacy.id);
  assert.equal((await db.query('select count(*)::int as n from website_private.enrollment_drive_eligible_support')).rows[0].n, documents.length);
}
