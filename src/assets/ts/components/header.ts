// 共通ヘッダーのナビゲーションとスクロール表示。対象の要素がある場合だけイベントを登録する。
export function initHeader() {
  const menuButton = document.querySelector<HTMLButtonElement>('.menu-toggle');
  const siteNavigation = document.querySelector<HTMLElement>('#navigation');
  function setMenuOpen(open: boolean) {
    menuButton?.setAttribute('aria-expanded', String(open));
    menuButton?.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
    siteNavigation?.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
    if (open) updateMenuHeight();
  }
  function updateMenuHeight() {
    const headerBottom = document.querySelector('.header')?.getBoundingClientRect().bottom || 73;
    siteNavigation?.style.setProperty('--menu-top', `${headerBottom}px`);
  }
  setMenuOpen(false);
  menuButton?.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    setMenuOpen(open);
  });
  const navGroups = [...document.querySelectorAll<HTMLDetailsElement>('.nav-group')];
  siteNavigation?.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) setMenuOpen(false);
  });
  window.addEventListener('resize', () => {
    if (window.matchMedia('(min-width: 1100px)').matches) setMenuOpen(false);
    else if (siteNavigation?.classList.contains('open')) updateMenuHeight();
  });
  const navCloseTimers = new Map<HTMLDetailsElement, ReturnType<typeof setTimeout>>();
  function closeNavGroup(group: HTMLDetailsElement, immediate = false) {
    clearTimeout(navCloseTimers.get(group));
    if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      group.classList.remove('nav-closing');
      group.open = false;
      navCloseTimers.delete(group);
      return;
    }
    group.classList.add('nav-closing');
    navCloseTimers.set(
      group,
      setTimeout(() => {
        group.open = false;
        group.classList.remove('nav-closing');
        navCloseTimers.delete(group);
      }, 200),
    );
  }
  navGroups.forEach((group) => {
    group.addEventListener('toggle', () => {
      if (group.open)
        navGroups.forEach((other) => {
          if (group !== other) closeNavGroup(other, true);
        });
    });
    group.addEventListener('mouseenter', () => {
      if (window.matchMedia('(min-width:1100px) and (hover:hover)').matches) {
        clearTimeout(navCloseTimers.get(group));
        navCloseTimers.delete(group);
        group.classList.remove('nav-closing');
        group.open = true;
      }
    });
    group.addEventListener('mouseleave', () => {
      if (
        window.matchMedia('(min-width:1100px) and (hover:hover)').matches &&
        !group.contains(document.activeElement)
      )
        closeNavGroup(group);
    });
    group.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !group.contains(event.relatedTarget as Node))
        closeNavGroup(group, true);
    });
  });
  document.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('.header')) {
      navGroups.forEach((group) => closeNavGroup(group, true));
      setMenuOpen(false);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const menuWasOpen = menuButton?.getAttribute('aria-expanded') === 'true';
      const activeGroup = navGroups.find(
        (group) => group.open && group.contains(document.activeElement),
      );
      navGroups.forEach((group) => closeNavGroup(group, true));
      activeGroup?.querySelector('summary')?.focus();
      setMenuOpen(false);
      if (menuWasOpen) menuButton?.focus();
    }
  });
  // 上へスクロールしたときやナビゲーションを操作するときは、ヘッダーを表示する。
  (() => {
    const header = document.querySelector<HTMLElement>('.header');
    if (!header) return;
    const scrollPosition = () =>
      Math.max(
        0,
        Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight),
      );
    let previous = scrollPosition();
    let travel = 0;
    let frame = 0;
    const update = () => {
      frame = 0;
      const position = scrollPosition();
      const delta = position - previous;
      previous = position;
      const interacting =
        menuButton?.getAttribute('aria-expanded') === 'true' ||
        navGroups.some((group) => group.open) ||
        header.querySelector(':focus-visible');
      if (position <= header.offsetHeight + 24 || interacting) {
        header.classList.remove('header-hidden');
        travel = 0;
        return;
      }
      if (!delta) return;
      travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
      if (travel >= 16) header.classList.add('header-hidden');
      else if (travel <= -8) header.classList.remove('header-hidden');
    };
    const reset = () => {
      header.classList.remove('header-hidden');
      previous = scrollPosition();
      travel = 0;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!frame) frame = requestAnimationFrame(update);
      },
      { passive: true },
    );
    window.addEventListener('resize', reset);
    window.addEventListener('pageshow', reset);
    header.addEventListener('focusin', reset);
    navGroups.forEach((group) =>
      group.addEventListener('toggle', () => {
        if (group.open) reset();
      }),
    );
  })();
}
