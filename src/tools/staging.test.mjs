import test from 'node:test';
import assert from 'node:assert/strict';
import { environment, renderPage } from '../../build.mjs';

test('staging retains the same navigation and page links as the unrestricted site', async () => {
  for (const base of ['/', '/preview/']) {
    const staging = environment('staging', { base });
    const production = environment('production', { base });
    for (const url of staging.publishedPages) {
      const html = await renderPage(url, staging);
      assert.equal(html, await renderPage(url, production));
      assert.doesNotMatch(html, /aria-disabled="true"/);
    }
    const top = await renderPage('/', staging);
    assert.ok(top.includes(`href="${base}plan/"`));
    assert.ok(top.includes(`href="${base}contact/"`));
  }
});
