import test from 'node:test';
import assert from 'node:assert/strict';
import { environment, readData, renderPage } from '../../build.mjs';
import { stagingHtml, stagingNavigation } from './staging.mjs';

test('staging navigation omits unpublished links and empty groups without changing source data', async () => {
  const { navigation } = await readData();
  const original = JSON.stringify(navigation);
  const env = environment('staging');
  const filtered = stagingNavigation(navigation, env.publishedPages);
  for (const group of [...filtered.header, ...filtered.footer]) {
    if (group.items) assert.ok(group.items.length);
    for (const item of group.items ?? [group]) assert.ok(env.publishedPages.includes(item.href));
  }
  assert.equal(JSON.stringify(navigation), original);
});

test('staging disables unpublished links including index.html, query strings and absolute URLs', () => {
  const env = environment('staging', {
    base: '/preview/',
    siteUrl: 'https://example.com/preview/',
  });
  const html = stagingHtml(
    '<a class="card" href="/preview/plan/?a=1">料金</a>' +
      '<a href="https://example.com/preview/contact/index.html#form">相談</a>' +
      '<a href="../area/">エリア</a><a href="#main">本文</a>' +
      '<a href="/preview/service/index.html">サービス</a>' +
      '<a href="https://other.example/plan/">外部</a><a href="tel:05012345678">電話</a>',
    '/features/url/',
    env,
  );
  assert.match(html, /class="card" aria-disabled="true">料金/);
  assert.doesNotMatch(html, /href="[^"]*(?:\/plan\/\?|\/contact\/)/);
  for (const href of [
    '../area/',
    '#main',
    '/preview/service/index.html',
    'https://other.example/plan/',
    'tel:05012345678',
  ])
    assert.ok(html.includes(`href="${href}"`));
});

test('all six staging pages render without unpublished navigation; Pages retains all links', async () => {
  const env = environment('staging', { base: '/' });
  for (const url of env.publishedPages) {
    const html = await renderPage(url, env);
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="(\/[^"?#]*)(?:[?#][^"]*)?"/g))
      assert.ok(env.publishedPages.includes(href), `${url}: unpublished link ${href}`);
  }
  const pages = await renderPage('/', environment('pages'));
  assert.match(pages, /href="\/Target-One\/plan\/"/);
  assert.doesNotMatch(pages, /aria-disabled="true"/);
});
