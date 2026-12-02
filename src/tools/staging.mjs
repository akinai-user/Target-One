// ステージングだけ公開範囲を制限する。編集元とPages向けHTMLには適用しない。
export function stagingNavigation(navigation, publishedPages) {
  const allowed = new Set(publishedPages);
  const groups = (items) =>
    items.flatMap((group) => {
      if (!group.items) return allowed.has(group.href) ? [group] : [];
      const items = group.items.filter((item) => allowed.has(item.href));
      return items.length ? [{ ...group, items }] : [];
    });
  return { ...navigation, header: groups(navigation.header), footer: groups(navigation.footer) };
}

export function stagingHtml(html, pageUrl, env) {
  const origin = new URL(env.siteUrl).origin;
  const current = new URL(env.base + pageUrl.slice(1), origin);
  const allowed = new Set(env.publishedPages);
  // カードやボタンのレイアウトを維持し、未公開ページへ移動するhrefだけを除く。
  // アンカーの開始タグだけが対象なので、本文・画像・JSON-LDは変更しない。
  return html.replace(/<a\b[^>]*>/gi, (tag) =>
    tag.replace(/\s+href\s*=\s*(["'])(.*?)\1/i, (attribute, quote, href) => {
      const target = new URL(href.replaceAll('&amp;', '&'), current);
      if (target.origin !== origin) return attribute;
      const relative = target.pathname.startsWith(env.base)
        ? '/' + target.pathname.slice(env.base.length)
        : null;
      const url = relative?.replace(/index\.html$/, '');
      return allowed.has(url) ? attribute : ' aria-disabled="true"';
    }),
  );
}
