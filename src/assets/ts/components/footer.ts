// 共通フッターの開閉。画面幅が変わったときも表示状態とアクセシビリティ属性を揃える。
export function initFooter() {
  // PCではフッターのリンクを常時表示し、SPでは見出しごとに開閉する。
  (() => {
    const mobile = window.matchMedia('(max-width: 1099px)');
    document.querySelectorAll<HTMLButtonElement>('.footer-toggle').forEach((button) => {
      const links = document.getElementById(button.getAttribute('aria-controls')!);
      if (!links) return;
      const sync = () => {
        button.disabled = !mobile.matches;
        button.setAttribute('aria-expanded', String(!mobile.matches));
        if (mobile.matches && links.contains(document.activeElement)) button.focus();
        links.hidden = mobile.matches;
      };
      button.addEventListener('click', () => {
        if (!mobile.matches) return;
        links.hidden = !links.hidden;
        button.setAttribute('aria-expanded', String(!links.hidden));
      });
      mobile.addEventListener('change', sync);
      sync();
    });
  })();
}
