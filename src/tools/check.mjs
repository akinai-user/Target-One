// 生成物の検査。内部リンク・アンカー・CSS内の画像・SEO情報と、開発用ファイルの公開混入を確認する。
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function files(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await files(file)));
    else result.push(file);
  }
  return result;
}

export async function checkSite(directory, env, { unpublishedPages = [] } = {}) {
  const all = await files(directory);
  const errors = [];
  const pages = all.filter((file) => file.endsWith('/index.html'));
  let references = 0;
  const ids = new Map();
  for (const file of pages) {
    const html = await readFile(file, 'utf8');
    ids.set(file, new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1])));
  }
  for (const file of all) {
    const relativeFile = path.relative(directory, file).split(path.sep).join('/');
    const serverFile =
      env.formEnabled &&
      [
        'api/contact.php',
        'api/config.php',
        'api/delivery.php',
        'api/retry.php',
        'api/consultation-times.php',
        'api/holidays.json',
      ].includes(relativeFile);
    if (
      (!serverFile && /\.(?:ejs|scss|ts|json|php|py|zip|map)$/.test(file)) ||
      /(?:^|\/)(?:\.env|node_modules|src)(?:\.|\/|$)/.test(path.relative(directory, file))
    )
      errors.push(`Source file published: ${file}`);
    if (!file.endsWith('.html')) continue;
    const html = await readFile(file, 'utf8');
    if (file.endsWith('/index.html')) {
      if ([...html.matchAll(/<h1(?:\s|>)/g)].length !== 1) errors.push(`${file}: expected one h1`);
      if (
        !/<title>[^<]+<\/title>/.test(html) ||
        !/<meta[^>]*name="description"[^>]*content="[^"]+"/.test(html)
      )
        errors.push(`${file}: missing metadata`);
    }
    for (const match of html.matchAll(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
    )) {
      try {
        JSON.parse(match[1]);
      } catch {
        errors.push(`${file}: invalid JSON-LD`);
      }
    }
    for (const match of html.matchAll(/\b(href|src|action)=["']([^"']+)["']/g)) {
      const [, , value] = match;
      const decoded = value.replaceAll('&amp;', '&');
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(decoded)) continue;
      const url = new URL(
        decoded,
        'https://local.test' + env.base + path.relative(directory, file),
      );
      if (!url.pathname.startsWith(env.base)) {
        errors.push(`${file}: outside base ${value}`);
        continue;
      }
      const relative = decodeURIComponent(url.pathname.slice(env.base.length));
      // ステージングの既知の未公開ページへのリンクは、404を表示するため維持する。
      if (
        env.mode === 'staging' &&
        match[1] === 'href' &&
        unpublishedPages.includes('/' + relative.replace(/index\.html$/, ''))
      )
        continue;
      // PHPの送信先はサーバー側で用意する。Pagesでは従来どおり送信停止の画面を保つ。
      if (match[1] === 'action' && relative === 'api/contact.php') continue;
      let destination = path.join(directory, relative);
      if (url.pathname.endsWith('/')) destination = path.join(destination, 'index.html');
      references++;
      try {
        if (!(await stat(destination)).isFile()) throw new Error();
      } catch {
        errors.push(`${file}: missing ${value}`);
        continue;
      }
      if (
        url.hash &&
        ids.has(destination) &&
        !ids.get(destination).has(decodeURIComponent(url.hash.slice(1)))
      )
        errors.push(`${file}: missing anchor ${value}`);
    }
  }
  for (const file of all.filter((file) => file.endsWith('.css'))) {
    const css = await readFile(file, 'utf8');
    for (const match of css.matchAll(/url\(\s*["']?([^\s)'";]+)["']?\s*\)/g)) {
      if (/^(?:data:|https?:|\/\/|#)/.test(match[1])) continue;
      const target = path.resolve(path.dirname(file), match[1]);
      try {
        await stat(target);
      } catch {
        errors.push(`${file}: missing CSS asset ${match[1]}`);
      }
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(
    `Verified ${pages.length} pages, ${references} local references, CSS assets and JSON-LD; no unexpected source files.`,
  );
  return { pages: pages.length, references };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { output, environment } = await import('../../build.mjs');
  await checkSite(
    output,
    environment(process.argv.includes('--production') ? 'production' : 'pages'),
  );
}
