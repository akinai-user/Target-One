// 計測IDが設定されている場合だけ計測タグを読み込む。GTMを優先して二重計測を防ぐ。
export function initAnalytics() {
  const config: TargetOneConfig = window.TARGET_ONE_CONFIG || {};
  if (/^GTM-[A-Z0-9]+$/.test(config.gtmId || '')) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(config.gtmId!)}`;
    document.head.append(script);
  } else if (/^G-[A-Z0-9]+$/.test(config.ga4Id || '')) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', config.ga4Id);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.ga4Id!)}`;
    document.head.append(script);
  }
}
