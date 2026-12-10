import { defineConfig } from 'vite';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
// 追加のTypeScript実行ツールを使わずNode.jsで動かすため、生成処理はJavaScriptで共用する。
import {
  root,
  source,
  output,
  readData,
  environment,
  renderPage,
  compileStyles,
  styleName,
} from './build.mjs';

export default defineConfig(({ mode }) => {
  const env = environment(mode);
  const cssCache = new Map<string, string>();
  return {
    root: source,
    publicDir: false,
    base: env.base,
    define: { __TARGET_ONE_FORM_ENABLED__: JSON.stringify(env.formEnabled) },
    appType: 'mpa',
    build: { outDir: output },
    server: {
      host: '127.0.0.1',
      port: 5173,
      fs: { allow: [source, path.join(root, 'node_modules')] },
    },
    preview: { host: '127.0.0.1', port: 4173 },
    plugins: [
      {
        // EJSとSCSSは開発時に変換し、TypeScriptの読み込みはViteに任せる。
        name: 'target-one-ejs',
        configurePreviewServer(server) {
          if (mode !== 'staging') return;
          // 静的ファイルが見つからなかった場合も、配信先と同じ404画面を返す。
          return () => {
            server.middlewares.use(async (request, response, next) => {
              try {
                const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
                const relative = decodeURIComponent(pathname).slice(env.base.length);
                const directory = path.join(root, 'upload-staging');
                const target = path.resolve(directory, relative);
                if (
                  target.startsWith(directory + path.sep) &&
                  (await stat(target).catch(() => null))?.isFile()
                )
                  return next();
                const html = await readFile(path.join(root, 'upload-staging/404.html'), 'utf8');
                response.statusCode = 404;
                response.setHeader('Content-Type', 'text/html; charset=utf-8');
                response.end(html);
              } catch (error) {
                next(error as Error);
              }
            });
          };
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            const base = server.config.base;
            let pathname = decodeURI(new URL(request.url ?? '/', 'http://localhost').pathname);
            if (base !== '/' && pathname.startsWith(base))
              pathname = '/' + pathname.slice(base.length);
            try {
              if (pathname.startsWith('/assets/css/')) {
                const data = await readData();
                const name = path.basename(pathname);
                const page = Object.values(data.pages).find(
                  (page: any) => styleName(page.styles) === name,
                ) as any;
                if (!page) return next();
                if (!cssCache.has(name)) cssCache.set(name, await compileStyles(page.styles));
                response.setHeader('Content-Type', 'text/css; charset=utf-8');
                response.end(cssCache.get(name));
                return;
              }
              if (pathname.endsWith('/') || pathname.endsWith('/index.html')) {
                const url = pathname.replace(/index\.html$/, '');
                const data = await readData();
                if (!data.pages[url]) return next();
                const html = await renderPage(url, { ...env, base }, { dev: true, data });
                response.setHeader('Content-Type', 'text/html; charset=utf-8');
                response.end(await server.transformIndexHtml(request.url ?? pathname, html));
                return;
              }
              if (['/robots.txt', '/sitemap.xml', '/404.html', '/.nojekyll'].includes(pathname)) {
                response.setHeader(
                  'Content-Type',
                  pathname.endsWith('.xml') ? 'application/xml' : 'text/plain; charset=utf-8',
                );
                response.end(await readFile(path.join(source, 'static', pathname)));
                return;
              }
              next();
            } catch (error) {
              next(error as Error);
            }
          });
        },
        handleHotUpdate({ file, server }) {
          if (file.startsWith(source) && /\.(ejs|scss|ts|json)$/.test(file)) {
            // pages配下に置いたSCSSや共通データの編集も、全体の表示へ反映する。
            cssCache.clear();
            server.ws.send({ type: 'full-reload' });
            return [];
          }
        },
      },
    ],
  };
});
