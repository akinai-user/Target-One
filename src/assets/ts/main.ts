import { initSettings } from './components/settings';
import { initHeader } from './components/header';
import { initFooter } from './components/footer';
import { initFilter } from './components/filter';
import { initCaseSlider } from './components/case-slider';
import { initForm } from './components/form';
import { initAnalytics } from './components/analytics';
import { initTopContact } from './pages/top';
import { initAnimation } from './components/animation';
import { initBackToTop } from './components/back-to-top';
import { initPlanComparison } from './pages/plan';

// フォームと計測が共通設定を参照するため、設定を最初に初期化する。
initSettings();
initHeader();
initFooter();
initBackToTop();
initFilter();
initCaseSlider();
initPlanComparison();
initForm();
initAnalytics();
// 共通の日付制約を設定してから、TOPの画面切替と表示アニメーションを準備する。
initTopContact();
initAnimation();
