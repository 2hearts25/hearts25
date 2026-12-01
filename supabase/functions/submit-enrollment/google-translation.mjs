import { TRANSLATION_LOCALES } from './translation.mjs';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const encoder = new TextEncoder();
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwtPart = value => base64url(encoder.encode(JSON.stringify(value)));
const languages = new Set(TRANSLATION_LOCALES);

export function createGoogleTranslator(credentialsJson, request = fetch) {
  let token;
  let pendingToken;

  async function authenticate(credentials) {
    const pem = credentials.private_key;
    if (typeof pem !== 'string' || !/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----\s*$/.test(pem)) {
      throw new Error('Invalid translation service account key');
    }
    const keyBytes = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', keyBytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const iat = Math.floor(Date.now() / 1000);
    const unsigned = jwtPart({ alg: 'RS256', typ: 'JWT' }) + '.' + jwtPart({
      iss: credentials.client_email, scope: 'https://www.googleapis.com/auth/cloud-translation',
      aud: TOKEN_URL, iat, exp: iat + 3600,
    });
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned));
    const response = await request(TOKEN_URL, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: unsigned + '.' + base64url(new Uint8Array(signature)),
      }),
    });
    if (!response.ok) throw new Error(`Google translation authentication failed (${response.status})`);
    const { access_token, expires_in } = await response.json();
    if (typeof access_token !== 'string' || !access_token || !Number.isFinite(expires_in) || expires_in <= 0) {
      throw new Error('Invalid Google translation token response');
    }
    return { value: access_token, expires: Date.now() + expires_in * 1000 };
  }

  return async ({ field, record, sourceHash, text }) => {
    const credentials = JSON.parse(credentialsJson);
    if (credentials?.type !== 'service_account'
      || !/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[0-9]+)$/.test(credentials.project_id ?? '')
      || credentials.client_email !== `h2h-translation-engine@${credentials.project_id}.iam.gserviceaccount.com`) {
      throw new Error('Invalid Google translation service account');
    }
    if (!token || token.expires <= Date.now() + 60000) {
      pendingToken ??= authenticate(credentials).finally(() => { pendingToken = undefined; });
      token = await pendingToken;
    }
    const access = token;
    const parent = `projects/${credentials.project_id}/locations/global`;
    const response = await request(`https://translation.googleapis.com/v3/${parent}:translateText`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${access.value}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [text], mimeType: 'text/plain', targetLanguageCode: 'en', model: parent + '/models/general/nmt',
        // Standard NMT has no question-context parameter. The canonical field ID is request metadata.
        labels: { question: field.toLowerCase().replace(/\./g, '_') },
      }),
    });
    if (response.status === 401 && token === access) token = undefined;
    if (!response.ok) throw new Error(`Google translation request failed (${response.status})`);
    const { translations } = await response.json();
    if (!Array.isArray(translations) || translations.length !== 1 || typeof translations[0]?.translatedText !== 'string') {
      throw new Error('Invalid Google translation response');
    }
    const { translatedText: english, detectedLanguageCode } = translations[0];
    const detected = typeof detectedLanguageCode === 'string' ? detectedLanguageCode.toLowerCase().split('-')[0] : '';
    const sourceLanguage = languages.has(detected) && (detected !== 'en' || english === text) ? detected : 'unknown';
    return { field, record, sourceHash, english, sourceLanguage, version: 'google-v3-nmt-v1' };
  };
}
