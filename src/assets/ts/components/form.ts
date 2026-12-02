// 下層の相談・資料請求フォームと共通の日付制約。確認ダイアログを経由し、受付停止中は送信しない。
import { sitePath } from './settings';
export function initForm() {
  const config: TargetOneConfig = window.TARGET_ONE_CONFIG || {};
  // 日程は日本時間を基準に、3営業日以降。祝日カレンダーは2026〜2030年を同梱。
  const holidays = new Set(window.TARGET_ONE_HOLIDAYS || []);
  const dateKey = (date: Date) =>
    `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const isBusinessDay = (date: Date) =>
    ![0, 6].includes(date.getUTCDay()) && !holidays.has(dateKey(date));
  const todayJP = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  const minimumDate = new Date(`${todayJP}T00:00:00Z`);
  let days = 0;
  while (days < 3) {
    minimumDate.setUTCDate(minimumDate.getUTCDate() + 1);
    if (isBusinessDay(minimumDate)) days++;
  }
  document.querySelectorAll<HTMLInputElement>('input[type=date]').forEach((input) => {
    input.min = dateKey(minimumDate);
    input.addEventListener('input', () => {
      input.setCustomValidity('');
      if (
        input.value &&
        (!isBusinessDay(new Date(`${input.value}T00:00:00Z`)) || input.value < input.min)
      )
        input.setCustomValidity('3営業日以降の、土日祝を除く平日をご選択ください。');
    });
  });
  const dialog = document.querySelector<HTMLDialogElement>('#confirm-dialog');
  let activeForm: TargetOneForm | null = null;
  const labels: Record<string, string> = {
    company: '会社名',
    name: 'お名前',
    email: 'メールアドレス',
    phone: '電話番号',
    url: 'HP',
    consultation: 'ご相談方法',
    'industry[]': '業種',
    area: '配信エリア',
    advertising: 'WEB広告の実施',
    message: 'ご質問・ご要望',
    position: '役職',
    source: '知ったきっかけ',
    form_type: 'お問い合わせ種別',
  };
  for (let i = 1; i <= 5; i++) {
    labels[`date${i}`] = `第${i}希望日`;
    labels[`time${i}`] = `第${i}希望時間`;
  }
  document
    .querySelectorAll<TargetOneForm>('[data-contact]:not([data-inline-contact])')
    .forEach((form) => {
      const industries = [...form.querySelectorAll<HTMLInputElement>('input[name="industry[]"]')];
      function validateIndustries() {
        industries[0]?.setCustomValidity(
          industries.some((input) => input.checked) ? '' : '業種を1つ以上選択してください。',
        );
      }
      industries.forEach((input) => input.addEventListener('change', validateIndustries));
      validateIndustries();
      if (config.formEnabled)
        fetch(`${config.endpoint}?token=1`, { credentials: 'same-origin' })
          .then((response) => response.json())
          .then((data) => (form.elements.token.value = data.token))
          .catch(() => {});
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        activeForm = form;
        const values = document.querySelector('#confirm-values')!;
        values.replaceChildren();
        const entries = new Map<string, FormDataEntryValue>();
        for (const [key, value] of new FormData(form)) {
          if (['token', 'website_check', 'consent'].includes(key) || !value) continue;
          entries.set(key, entries.has(key) ? `${entries.get(key)}、${value}` : value);
        }
        for (const [key, value] of entries) {
          const term = document.createElement('dt');
          term.textContent = labels[key] || key;
          const detail = document.createElement('dd');
          detail.textContent = value as string;
          values.append(term, detail);
        }
        dialog!.querySelector('.dialog-error')!.textContent = '';
        dialog!.showModal();
      });
    });
  dialog
    ?.querySelectorAll('.dialog-close,.edit-form')
    .forEach((button) => button.addEventListener('click', () => dialog!.close()));
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog!.close();
  });
  dialog
    ?.querySelector<HTMLButtonElement>('.send-form')
    ?.addEventListener('click', async (event) => {
      if (!activeForm) return;
      const error = dialog.querySelector('.dialog-error')!;
      if (!config.formEnabled) {
        error.textContent =
          '現在は制作プレビューです。送信先の設定が完了するまで、実際の送信は行われません。お急ぎの方は050-1780-2231へお問い合わせください。';
        return;
      }
      const button = event.currentTarget as HTMLButtonElement;
      button.disabled = true;
      button.textContent = '送信中…';
      error.textContent = '';
      try {
        const response = await fetch(config.endpoint!, {
          method: 'POST',
          body: new FormData(activeForm!),
          credentials: 'same-origin',
        });
        const result = await response.json();
        if (!response.ok || !result.success)
          throw new Error(
            result.message || '送信できませんでした。時間をおいて再度お試しください。',
          );
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: 'lead_complete',
          lead_type: activeForm!.elements.form_type.value,
        });
        location.assign(
          activeForm!.elements.form_type.value === '資料請求'
            ? sitePath('/request/thanks/')
            : sitePath('/contact/thanks/'),
        );
      } catch (reason) {
        error.textContent = (reason as Error).message;
        button.disabled = false;
        button.textContent = 'この内容で送信する →';
      }
    });
}
