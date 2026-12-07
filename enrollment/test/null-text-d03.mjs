// D-03 (2026-12-06 corrective release): absent optional elements must never appear as the literal text "null"
// (previously "null" / "nullnullnull" on the Parent Portal supplemental forms and the parent document-access page).
// Renders every supplemental form in all five languages in both completion modes, plus the document-access page in each of
// its states, from the built site (static dist/, production CSP, no backend reached). Synthetic only.
// Run after `node build.mjs`:  node enrollment/test/null-text-d03.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { SUPPLEMENTAL_FORMS } from '../supplemental-forms.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8896, site = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, [new URL('./serve.mjs', import.meta.url).pathname, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(resolve => server.stdout.once('data', resolve));
const browser = await chromium.launch({ executablePath: process.env.H2H_CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
const NULLISH = /\bnull\b|\bundefined\b/;
const visibleText = page => page.evaluate(() => document.querySelector('main')?.innerText ?? document.body.innerText);
let checked = 0;
try {
  const page = await browser.newPage();
  await page.route(url => !url.href.startsWith(site), route => route.abort());
  const forms = Object.keys(SUPPLEMENTAL_FORMS);
  assert.equal(forms.length, 8, 'eight supplemental forms');
  for (const lang of ['en', 'es', 'fr', 'ar', 'sw']) {
    const prefix = lang === 'en' ? '' : '/' + lang;
    for (const form of forms) for (const mode of ['online', 'upload']) {
      await page.goto(`${site}${prefix}/parent-portal/forms/?form=${form}&mode=${mode}`);
      await page.locator('#supp-h').waitFor();
      const text = await visibleText(page);
      assert.ok(!NULLISH.test(text), `${lang} ${form} ${mode}: ${(text.match(/.{0,40}\bnull\b.{0,40}/) || [])[0]}`);
      // Switch mode in the page as a parent would (re-render path), then submit empty to render error states.
      await page.locator(`input[name=mode]`).nth(mode === 'online' ? 1 : 0).check();
      await page.locator('#supp-app .nav button.button').click();
      await page.locator('#supp-msg').waitFor();
      const after = await visibleText(page);
      assert.ok(!NULLISH.test(after), `${lang} ${form} after mode switch/validation: ${(after.match(/.{0,40}\bnull\b.{0,40}/) || [])[0]}`);
      checked++;
    }
    // Unknown form id (the not-found state).
    await page.goto(`${site}${prefix}/parent-portal/forms/?form=does-not-exist`);
    await page.locator('#supp-app p').first().waitFor();
    assert.ok(!NULLISH.test(await visibleText(page)), lang + ' not-found state');
    // Parent document access: without a link token, and with one (date-of-birth prompt; the check itself is not reached).
    await page.goto(`${site}${prefix}/register/documents/`);
    await page.locator('#docs-h').waitFor();
    assert.ok(!NULLISH.test(await visibleText(page)), lang + ' documents page without token');
    await page.goto(`${site}${prefix}/register/documents/?fresh=1#t=synthetic-token`);
    await page.locator('#dob').waitFor();
    assert.ok(!NULLISH.test(await visibleText(page)), lang + ' documents page date-of-birth prompt');
    await page.locator('#docs-app button.button').click(); // empty date → error state with a message
    await page.locator('#docs-app [role=alert]').waitFor();
    assert.ok(!NULLISH.test(await visibleText(page)), lang + ' documents page error state');
  }
  // Legitimate values are untouched: a zero typed into a field is rendered as typed.
  await page.goto(`${site}/parent-portal/forms/?form=dcy-01236&mode=online`);
  await page.locator('#f-parentPhone').fill('0');
  assert.equal(await page.locator('#f-parentPhone').inputValue(), '0');
  console.log(`PASS no literal null/undefined in ${checked} form renders (8 forms × 5 languages × 2 modes, initial, mode switch and validation states), not-found and document-access states`);
} finally {
  await browser.close();
  server.kill();
}
