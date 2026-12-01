import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createGoogleTranslator } from '../../supabase/functions/submit-enrollment/google-translation.mjs';
import { processTranslationFields } from '../translation.mjs';
import en from '../i18n/en.mjs';
import es from '../i18n/es.mjs';

const schema = JSON.parse(await readFile(new URL('../schema.json', import.meta.url)));
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = JSON.stringify({
  type: 'service_account', project_id: 'test-project',
  client_email: 'h2h-translation-engine@test-project.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  token_uri: 'https://ignored.example',
});

test('Google V3 signs the service account assertion and sends only eligible free-text content', async () => {
  let authRequests = 0;
  const texts = [];
  const google = createGoogleTranslator(credentials, async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url === 'https://oauth2.googleapis.com/token') {
      authRequests++;
      const [header, claims, signature] = options.body.get('assertion').split('.');
      assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), { alg: 'RS256', typ: 'JWT' });
      const data = JSON.parse(Buffer.from(claims, 'base64url'));
      assert.equal(data.aud, url);
      assert.equal(data.scope, 'https://www.googleapis.com/auth/cloud-translation');
      assert.equal(data.iss, 'h2h-translation-engine@test-project.iam.gserviceaccount.com');
      assert.equal(data.exp - data.iat, 3600);
      assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',
        await crypto.subtle.importKey('spki', publicKey.export({ type: 'spki', format: 'der' }),
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']),
        Buffer.from(signature, 'base64url'), Buffer.from(header + '.' + claims)));
      return Response.json({ access_token: 'synthetic-token', expires_in: 3600 });
    }
    assert.equal(url, 'https://translation.googleapis.com/v3/projects/test-project/locations/global:translateText');
    assert.equal(options.headers.Authorization, 'Bearer synthetic-token');
    const body = JSON.parse(options.body);
    const [text] = body.contents;
    texts.push(text);
    const medication = text.includes('mg');
    assert.deepEqual(body, { contents: [text], mimeType: 'text/plain', targetLanguageCode: 'en',
      model: 'projects/test-project/locations/global/models/general/nmt',
      labels: { question: medication ? 'h_medsdesc' : 'pe_more' } });
    if (medication && texts.length === 1) return new Response('private response', { status: 401 });
    return Response.json({ translations: [{ detectedLanguageCode: 'es',
      translatedText: medication ? 'Do not give 2 mg.' : 'Shy.' }] });
  });
  const answers = Object.freeze({ 'h.meds': 'yes', 'h.medsDesc': 'No dar 2 mg.', 'pe.more': 'Tímido.',
    'c.first': 'Synthetic', 'c.program': 'full', 'pe.routines': 'N/A' });
  const input = { schema, answers, locale: 'es', dictionaries: { en, es }, adapter: request => {
    assert.ok(request.context.question && request.context.englishQuestion);
    return google(request);
  } };
  const first = await processTranslationFields(input);
  assert.equal(first.status, 'retry');
  assert.equal(first.retryMinutes, 5);
  assert.equal(first.rows[0].status, 'failed');
  assert.ok(!JSON.stringify(first).includes('private response'));
  const retry = await processTranslationFields({ ...input, previous: first.rows, attempt: 1 });
  assert.equal(retry.status, 'review_required');
  assert.deepEqual(retry.rows.map(row => [row.status, row.english]), [
    ['review_required', 'Do not give 2 mg.'], ['translated', 'Shy.'],
  ]);
  assert.deepEqual(texts, ['No dar 2 mg.', 'Tímido.', 'No dar 2 mg.']);
  assert.equal(authRequests, 2);
});
