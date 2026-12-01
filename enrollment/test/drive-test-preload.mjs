// Loaded only by the synthetic end-to-end runner, never by the Edge deployment.
const request = globalThis.fetch;
let injected = false;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  const drive = url.hostname === 'www.googleapis.com' &&
    (url.pathname.startsWith('/drive/v3/') || url.pathname.startsWith('/upload/drive/v3/'));
  const mock = Deno.env.get('H2H_DRIVE_TEST_MODE') === 'mock';
  const oauth = url.hostname === 'oauth2.googleapis.com' && init?.body instanceof URLSearchParams &&
    init.body.get('grant_type') === 'refresh_token';
  const response = await request(mock && (drive || oauth) ? 'http://127.0.0.1:9495' + url.pathname + url.search : input, init);
  if (!injected && drive && url.pathname.startsWith('/upload/') && init?.method === 'POST' && response.ok) {
    injected = true;
    await response.body?.cancel();
    return new Response(null, { status: 503 });
  }
  return response;
};
