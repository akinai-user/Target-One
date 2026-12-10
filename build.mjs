import { readFile, readdir, mkdir, writeFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ejs from 'ejs';
import * as sass from 'sass';
import { build as viteBuild, loadEnv } from 'vite';

export const root = fileURLToPath(new URL('./', import.meta.url));
export const source = path.join(root, 'src');
export const output = path.join(root, 'dist');
const escape = ejs.escapeXML;

// scriptタグを途中で閉じないようにしつつ、JSONとして読み戻した値は変えない。
export function serializeJsonLd(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

// データは生成時・描画時に読み直し、開発中のJSON変更も反映する。
export async function readData() {
  const names = ['site', 'pages', 'navigation', 'plans'];
  const values = await Promise.all(
    names.map(async (name) =>
      JSON.parse(await readFile(path.join(source, 'data', `${name}.json`), 'utf8')),
    ),
  );
  return Object.fromEntries(names.map((name, i) => [name, values[i]]));
}

// 公開先のベースパスと絶対URLを一か所で決め、ローカル・Pages・本番で共用する。
export function environment(mode = 'pages', overrides = {}) {
  const site = JSON.parse(readFileSync(path.join(source, 'data/site.json'), 'utf8'));
  const variables = { ...loadEnv(mode, root, ''), ...process.env };
  let base =
    overrides.base ??
    variables.SITE_BASE_PATH ??
    (mode === 'pages'
      ? new URL(site.pagesUrl).pathname
      : mode === 'production'
        ? new URL(site.siteUrl).pathname
        : '/');
  if (
    !base.startsWith('/') ||
    base.startsWith('//') ||
    /[?#\\]/.test(base) ||
    base.split('/').includes('..')
  )
    throw new Error('Base must be an absolute URL path, such as /Target-One/.');
  base = base === '/' ? '/' : `${base.replace(/\/+$/, '')}/`;
  const siteUrl =
    overrides.siteUrl ?? variables.SITE_URL ?? (mode === 'pages' ? site.pagesUrl : site.siteUrl);
  const url = new URL(siteUrl);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error('SITE_URL must be an HTTP(S) site root.');
  const formSetting = variables.SITE_FORM_ENABLED;
  if (formSetting !== undefined && !['true', 'false'].includes(formSetting))
    throw new Error('SITE_FORM_ENABLED must be true or false.');
  const formEnabled =
    formSetting === undefined ? ['production', 'staging'].includes(mode) : formSetting === 'true';
  if (mode === 'pages' && formEnabled)
    throw new Error('PHP contact forms must stay disabled on GitHub Pages.');
  const env = { mode, base, siteUrl: siteUrl.replace(/\/+$/, '') + '/', formEnabled };
  if (mode === 'staging')
    env.publishedPages = JSON.parse(readFileSync(path.join(source, 'data/staging.json'), 'utf8'));
  return env;
}

export function sitePath(value, env) {
  return value.startsWith('/') && !value.startsWith('//') ? env.base + value.slice(1) : value;
}

export function attributes(values) {
  return Object.entries(values)
    .map(([key, value]) => (value == null ? key : `${key}="${escape(value)}"`))
    .join(' ');
}

export function styleName(layers) {
  return `main-${createHash('sha256').update(layers.join(',')).digest('hex').slice(0, 10)}.css`;
}

// ページ設定のレイヤーだけを指定順でコンパイルし、共通CSSの干渉を防ぐ。
export async function compileStyles(layers) {
  if (!Array.isArray(layers) || layers.some((name) => !/^[a-z-]+$/.test(name)))
    throw new Error('Invalid style layers.');
  const result = await sass.compileStringAsync(
    `@use 'main' with ($layers: (${layers.map((name) => `'${name}'`).join(', ')},));`,
    {
      loadPaths: [path.join(source, 'assets/scss')],
      style: 'expanded',
      charset: false,
    },
  );
  return result.css;
}

// URL階層どおりにindex.ejsを再帰探索する。ページ追加時にエントリーを手動列挙しない。
export async function pageFiles(directory = path.join(source, 'pages')) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await pageFiles(file)));
    else if (entry.name === 'index.ejs') files.push(file);
  }
  return files;
}

export function pageUrl(file) {
  const relative = path
    .relative(path.join(source, 'pages'), path.dirname(file))
    .split(path.sep)
    .join('/');
  return relative ? `/${relative}/` : '/';
}

/**
 * ページ固有の本文を生成してから共通レイアウトへ渡す。
 * @param {string} url ページ設定のURL
 * @param {ReturnType<typeof environment>} env 公開環境の設定
 * @param {{ dev?: boolean, data?: Awaited<ReturnType<typeof readData>> }} [options] 開発表示の指定と読み込み済みの共通データ
 */
export async function renderPage(url, env, { dev = false, data } = {}) {
  data ??= await readData();
  const page = data.pages[url];
  if (!page || page.url !== url) throw new Error(`Missing page data: ${url}`);
  const filename = path.join(source, 'pages', url, 'index.ejs');
  const options = { root: source, views: [source], cache: false };
  const locals = {
    ...data,
    page,
    env,
    dev,
    attributes,
    serializeJsonLd,
    cssFile: styleName(page.styles),
    sitePath: (value) => sitePath(value, env),
  };
  const content = await ejs.renderFile(filename, locals, options);
  let html = await ejs.renderFile(
    path.join(source, 'layouts/default.ejs'),
    { ...locals, content },
    options,
  );
  // 従来のPages公開と同じ基準で、canonical・OGP・JSON-LDの絶対URLを置き換える。
  html = html.replaceAll(data.site.siteUrl, env.siteUrl);
  const prefixPaths = (markup) =>
    markup.replace(/((?:href|src|action)=["'])\/(?!\/)/g, (_, prefix) => prefix + env.base);
  // 開発中のアセットのベースパスはViteが付ける。
  // ナビゲーションとフォームだけをここで変換し、ベースパスの二重適用を防ぐ。
  html = dev ? html.replace(/<(?:a|form)\b[^>]*>/g, prefixPaths) : prefixPaths(html);
  return html;
}

export async function buildSite(env = environment()) {
  const output = path.join(root, env.mode === 'staging' ? 'upload-staging' : 'dist');
  const data = await readData();
  if (env.mode === 'pages' && data.site.runtime.formEnabled)
    throw new Error('PHP contact forms must stay disabled on GitHub Pages.');
  const files = await pageFiles();
  const allUrls = files.map(pageUrl);
  if (
    allUrls.length !== Object.keys(data.pages).length ||
    Object.keys(data.pages).some((url) => !allUrls.includes(url))
  )
    throw new Error('pages.json and src/pages/ must contain the same URLs.');
  const urls =
    env.mode === 'staging'
      ? [
          ...new Set([
            ...env.publishedPages,
            ...(env.formEnabled
              ? ['/contact/', '/contact/thanks/', '/request/', '/request/thanks/']
              : []),
          ]),
        ]
      : allUrls;
  if (
    !Array.isArray(urls) ||
    !urls.includes('/') ||
    new Set(urls).size !== urls.length ||
    urls.some((url) => !allUrls.includes(url))
  )
    throw new Error('Staging pages must be unique existing page URLs and include /.');
  // 編集元のsrcは残し、生成先のdistだけを作り直して古い生成物を除く。
  await rm(output, { recursive: true, force: true });
  await mkdir(path.join(output, 'assets/css'), { recursive: true });
  await cp(path.join(source, 'static'), output, { recursive: true });
  if (env.formEnabled) {
    await mkdir(path.join(output, 'api'), { recursive: true });
    for (const name of [
      'contact.php',
      'config.php',
      'delivery.php',
      'retry.php',
      'consultation-times.php',
      'holidays.json',
    ])
      await cp(path.join(source, 'server/api', name), path.join(output, 'api', name));
  }
  // 公開対象を限定する。開発用JSON・PHP・参考資料・保全アーカイブはコピーしない。
  for (const name of ['images', 'fonts']) {
    try {
      await cp(path.join(source, 'assets', name), path.join(output, 'assets', name), {
        recursive: true,
      });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const styles = new Map();
  for (const url of urls) {
    const page = data.pages[url];
    styles.set(styleName(page.styles), page.styles);
    const destination = path.join(output, url, 'index.html');
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, await renderPage(url, env, { data }));
  }
  for (const [name, layers] of styles)
    await writeFile(path.join(output, 'assets/css', name), await compileStyles(layers));
  await viteBuild({
    configFile: false,
    root: source,
    publicDir: false,
    base: env.base,
    define: { __TARGET_ONE_FORM_ENABLED__: JSON.stringify(env.formEnabled) },
    build: {
      outDir: path.join(output, 'assets/js'),
      emptyOutDir: false,
      target: 'esnext',
      minify: false,
      lib: {
        entry: path.join(source, 'assets/ts/main.ts'),
        name: 'TargetOne',
        formats: ['iife'],
        fileName: () => 'main.js',
      },
    },
  });
  // ファイル名を維持しつつ、更新時はCSS/JSの古いブラウザキャッシュを使わせない。
  const assetVersions = new Map();
  for (const relative of [
    'assets/js/main.js',
    ...[...styles.keys()].map((name) => `assets/css/${name}`),
  ]) {
    const contents = await readFile(path.join(output, relative));
    assetVersions.set(relative, createHash('sha256').update(contents).digest('hex').slice(0, 12));
  }
  for (const url of urls) {
    const file = path.join(output, url, 'index.html');
    let html = await readFile(file, 'utf8');
    for (const relative of [
      'assets/js/main.js',
      `assets/css/${styleName(data.pages[url].styles)}`,
    ]) {
      html = html.replaceAll(
        `${env.base}${relative}"`,
        `${env.base}${relative}?v=${assetVersions.get(relative)}"`,
      );
    }
    await writeFile(file, html);
  }
  const xml = escape;
  await writeFile(
    path.join(output, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls
        .filter((url) => !url.includes('/thanks/'))
        .map((url) => `<url><loc>${xml(env.siteUrl + url.slice(1))}</loc></url>`)
        .join('') +
      '</urlset>',
  );
  let robots = await readFile(path.join(source, 'static/robots.txt'), 'utf8');
  if (env.mode === 'pages') robots = robots.replace(/^Disallow: \/api\/\r?\n/m, '');
  robots = robots
    .replace(/^(Disallow: )\/(?!\/)/gm, (_, prefix) => prefix + env.base)
    .replace(/^Sitemap:.*$/m, `Sitemap: ${env.siteUrl}sitemap.xml`);
  await writeFile(path.join(output, 'robots.txt'), robots);
  const notFound = await readFile(path.join(source, 'static/404.html'), 'utf8');
  await writeFile(
    path.join(output, '404.html'),
    notFound.replace('href="/"', `href="${escape(env.base)}"`),
  );
  if (env.mode === 'staging')
    await writeFile(path.join(output, '.htaccess'), `ErrorDocument 404 ${env.base}404.html\n`);
  const { checkSite } = await import('./src/tools/check.mjs');
  await checkSite(output, env, {
    unpublishedPages: env.mode === 'staging' ? allUrls.filter((url) => !urls.includes(url)) : [],
  });
  console.log(
    `Built ${urls.length} pages (${styles.size} style sets), base=${env.base}, site=${env.siteUrl}`,
  );
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index < 0 ? undefined : args[index + 1];
  };
  const mode = option('--mode') ?? 'pages';
  if (!['pages', 'production', 'staging'].includes(mode))
    throw new Error('Build mode must be pages, production or staging.');
  await buildSite(environment(mode, { base: option('--base'), siteUrl: option('--site-url') }));
}
