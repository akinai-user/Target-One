// 共通生成処理の回帰テスト。サブディレクトリ公開のパスとJSON-LDの値を保つことを確認する。
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import { root, environment, readData, renderPage } from '../../build.mjs';

test('Vite applies a subdirectory base once, while EJS keeps navigation under that base', async () => {
  const env = environment('development', { base: '/campaign/' });
  const server = await createServer({
    configFile: path.join(root, 'vite.config.ts'),
    mode: 'development',
    base: env.base,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const html = await server.transformIndexHtml(
      '/campaign/',
      await renderPage('/', env, { dev: true }),
    );
    assert.match(html, /src="\/campaign\/assets\/ts\/main\.ts"/);
    assert.match(html, /src="\/campaign\/assets\/images\/top\/logo\.webp"/);
    assert.match(html, /href="\/campaign\/service\/"/);
    assert.match(html, /href="\/campaign\/assets\/css\/main-[\w]+\.css"/);
    assert.doesNotMatch(html, /\/campaign\/campaign\//);
  } finally {
    await server.close();
  }
});

test('JSON-LD text retains its value without introducing HTML script tags', async () => {
  const data = await readData();
  const schema = { '@context': 'https://schema.org', description: '<script> & </script>' };
  data.pages['/'].schemas = [schema];
  const html = await renderPage('/', environment('production'), { data });
  const match = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script\s*>/.exec(html);
  assert.ok(match);
  assert.deepEqual(JSON.parse(match[1]), schema);
});
