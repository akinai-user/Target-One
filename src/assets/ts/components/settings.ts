// 公開可能な共通設定と祝日を初期化する。APIの送信先にも公開環境のベースパスを適用する。
import site from '../../../data/site.json';
import holidays from '../../../data/holidays.json';
// ルート相対URLだけを補正し、外部URLやプロトコル相対URLはそのまま使用する。
export function sitePath(value: string) {
  return value.startsWith('/') && !value.startsWith('//')
    ? import.meta.env.BASE_URL + value.slice(1)
    : value;
}
export function initSettings() {
  window.TARGET_ONE_CONFIG = {
    ...site.runtime,
    formEnabled:
      document.querySelector<HTMLMetaElement>('meta[name="target-one-form-enabled"]')?.content ===
      'true',
    endpoint: sitePath(site.runtime.endpoint),
  };
  window.TARGET_ONE_HOLIDAYS = holidays;
}
