// 共通設定・フォーム要素・数値カウンターの型。複数の機能から参照する定義をここにまとめる。
declare const __TARGET_ONE_FORM_ENABLED__: boolean;
interface TargetOneConfig {
  formEnabled?: boolean;
  endpoint?: string;
  gtmId?: string;
  ga4Id?: string;
}

interface Window {
  TARGET_ONE_CONFIG?: TargetOneConfig;
  TARGET_ONE_HOLIDAYS?: string[];
  dataLayer: unknown[];
  gtag: (...args: unknown[]) => void;
}

interface TargetOneForm extends HTMLFormElement {
  readonly elements: HTMLFormControlsCollection & Record<string, HTMLInputElement>;
}

interface TopCounter {
  original: string;
  value: number;
  decimals: number;
  display: HTMLSpanElement;
  start: number | null;
}

interface CounterElement extends HTMLElement {
  _topCounter?: TopCounter;
}
