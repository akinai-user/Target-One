// TOPフォーム固有の入力検証と画面切替。プレビュー用の確認・完了表示では実送信しない。
export function initTopContact() {
  const section = document.querySelector('.consult');
  if (!section) return;
  const form = section!.querySelector<TargetOneForm>('[data-inline-contact]')!;
  const settings: TargetOneConfig = window.TARGET_ONE_CONFIG || {};
  const previewScreen = new URL(location.href).searchParams.get('contact-preview');
  const preview = ['confirm', 'complete'].includes(previewScreen!);
  const screens = [...section!.querySelectorAll<HTMLElement>('[data-consult-screen]')];
  const sendButton = section!.querySelector<HTMLButtonElement>('[data-consult-send]')!;
  const editButton = section!.querySelector<HTMLButtonElement>('[data-consult-edit]')!;
  const sendError = section!.querySelector('.consult-send-error')!;
  const holidays = new Set(window.TARGET_ONE_HOLIDAYS || []);
  const fieldNames: Record<string, string> = {
    consultation: 'お問い合わせ種別',
    company: '会社/個人/団体名',
    name: 'お名前',
    url: 'HP',
    email: 'メールアドレス',
    phone: '電話番号',
    message: 'ご質問・ご要望・お困りごと',
  };
  let attempted = false;
  let sending = false;
  let tokenRequest: Promise<void> | null;

  // 完了画面にも同じ流れのカードを使い、完了・次の手順を示す目印を加える。
  const completedSteps = section!.querySelector('.consult-steps')!.cloneNode(true) as HTMLElement;
  completedSteps.setAttribute('aria-label', 'お申し込み後の流れ');
  ['✓ 完了', '次はここ'].forEach((text, index) => {
    const badge = document.createElement('span');
    badge.className = `consult-step-state${index === 1 ? ' consult-step-state-next' : ''}`;
    badge.textContent = text;
    completedSteps.children[index].prepend(badge);
  });
  completedSteps.children[1].setAttribute('aria-current', 'step');
  section!.querySelector('[data-consult-complete-steps]')!.append(completedSteps);

  const controls = (
    [...form.elements] as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]
  ).filter((control) => control.willValidate && control.name && control.name !== 'website_check');
  controls.forEach((control) => {
    const errorId = `${control.name}-error`;
    const existing = control.getAttribute('aria-describedby');
    control.setAttribute('aria-describedby', [existing, errorId].filter(Boolean).join(' '));
  });

  async function loadToken() {
    if (form.elements.token.value) return;
    if (!tokenRequest) {
      tokenRequest = (async () => {
        const endpoint = new URL(settings.endpoint || form.action, location.href);
        endpoint.searchParams.set('token', '1');
        const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
        const result = await response.json();
        if (!response.ok || !result.token)
          throw new Error('ページを再読み込みしてから、再度お試しください。');
        form.elements.token.value = result.token;
      })().finally(() => {
        tokenRequest = null;
      });
    }
    await tokenRequest;
  }
  if (settings.formEnabled && !preview) loadToken().catch(() => {});

  function validate() {
    const errors = new Map<string, string>();
    const add = (name: string, message: string) => {
      if (!errors.has(name)) errors.set(name, message);
    };
    controls.forEach((control) => {
      if (['text', 'email', 'url', 'tel', 'textarea'].includes(control.type)) {
        control.value = control.value.trim();
      }
      if (control.validity.valueMissing) {
        const message =
          control.name === 'consent'
            ? '内容をご確認のうえ、同意にチェックを入れてください。'
            : `${fieldNames[control.name] || control.getAttribute('aria-label')}を${control.type === 'radio' || control.tagName === 'SELECT' ? '選択' : '入力'}してください。`;
        add(control.name, message);
      } else if (control.validity.typeMismatch) {
        add(
          control.name,
          control.type === 'email'
            ? '正しいメールアドレスを入力してください。'
            : '「https://」または「http://」で始まるURLを入力してください。',
        );
      } else if (!control.validity.valid && control.type !== 'date') {
        add(control.name, control.validationMessage);
      }
    });
    if (form.elements.url.value) {
      try {
        if (!['https:', 'http:'].includes(new URL(form.elements.url.value).protocol))
          throw new Error();
      } catch {
        add('url', '「https://」または「http://」で始まるURLを入力してください。');
      }
    }
    const phone = form.elements.phone.value;
    if (
      phone &&
      (!/^\+?[\d()\s-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g, '')))
    ) {
      add(
        'phone',
        '電話番号を正しく入力してください（ハイフンあり・なし、どちらも入力できます）。',
      );
    }
    const selectedDates = new Set();
    for (let index = 1; index <= 3; index++) {
      const date = form.elements[`date${index}`];
      const time = form.elements[`time${index}`];
      if (date.validity.badInput) add(date.name, '正しい日付を入力してください。');
      if (date.value) {
        const day = new Date(`${date.value}T00:00:00Z`);
        if (date.value < date.min || [0, 6].includes(day.getUTCDay()) || holidays.has(date.value)) {
          add(date.name, '本日から3営業日以降の、土日祝を除く平日をご選択ください。');
        }
      }
      if (index === 3) {
        if (date.value && !time.value) add(time.name, '第3希望の時間を入力してください。');
        if (time.value && !date.value) add(date.name, '第3希望の日付を入力してください。');
      }
      if (date.value && time.value) {
        const key = `${date.value} ${time.value}`;
        if (selectedDates.has(key)) add(time.name, '他の希望と異なる日時をご選択ください。');
        selectedDates.add(key);
      }
    }
    section!.querySelectorAll('.consult-field-error').forEach((node) => {
      node.textContent = '';
    });
    controls.forEach((control) => {
      const invalid = errors.has(control.name);
      if (invalid) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    });
    errors.forEach((message, name) => {
      section!.querySelector(`#${name}-error`)!.textContent = message;
    });
    return errors;
  }

  function showScreen(name: string) {
    screens.forEach((screen) => {
      screen.hidden = screen.dataset.consultScreen !== name;
    });
    const titleId = name === 'input' ? 'consult-title' : `consult-${name}-title`;
    section!.setAttribute('aria-labelledby', titleId);
    const title = document.getElementById(titleId)!;
    title.setAttribute('tabindex', '-1');
    section!.scrollIntoView({ behavior: 'instant', block: 'start' });
    title.focus({ preventScroll: true });
  }

  function renderSummary() {
    const summary = section!.querySelector('#consult-summary')!;
    summary.replaceChildren();
    const data = new FormData(form);
    const formatDate = (date: FormDataEntryValue) => {
      const [year, month, day] = (date as string).split('-');
      return `${year}/${month}/${day}`;
    };
    const rows: [string, FormDataEntryValue | null][] = [
      ['お問い合わせ種別', data.get('consultation')],
      [
        '希望日時',
        [1, 2, 3]
          .map((index) => {
            const date = data.get(`date${index}`);
            return `第${index}希望：${date ? `${formatDate(date)} ${data.get(`time${index}`)}` : '未入力'}`;
          })
          .join('\n'),
      ],
      ...['company', 'name', 'url', 'email', 'phone', 'message'].map(
        (name): [string, FormDataEntryValue] => [fieldNames[name], data.get(name) || '未入力'],
      ),
    ];
    rows.forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'consult-summary-row';
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value as string;
      row.append(term, detail);
      summary.append(row);
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (sending) return;
    attempted = true;
    const errors = validate();
    if (errors.size) {
      const first = controls.find((control) => errors.has(control.name))!;
      first.scrollIntoView({ block: 'center', behavior: 'instant' });
      first.focus({ preventScroll: true });
      return;
    }
    renderSummary();
    sendError.textContent = '';
    showScreen('confirm');
  });
  form.addEventListener('change', () => {
    if (attempted) validate();
  });
  // 確認画面から戻るときも、名前や自由入力欄の空白を含む入力内容を保つ。
  editButton.addEventListener('click', () => {
    if (!sending) showScreen('input');
  });
  sendButton.addEventListener('click', async () => {
    if (sending) return;
    sendError.textContent = '';
    if (preview) {
      showScreen('complete');
      return;
    }
    if (!settings.formEnabled) {
      sendError.textContent =
        '現在は受付準備中のため、このフォームからは送信できません。お急ぎの方は050-1780-2231へお問い合わせください。';
      return;
    }
    sending = true;
    sendButton.disabled = true;
    editButton.disabled = true;
    sendButton.textContent = '送信中…';
    section!.querySelector('.consult-confirm')!.setAttribute('aria-busy', 'true');
    try {
      await loadToken();
      const response = await fetch(settings.endpoint || form.action, {
        method: 'POST',
        body: new FormData(form),
        credentials: 'same-origin',
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw new Error(result.message || '送信できませんでした。時間をおいて再度お試しください。');
      if (!result.receipt_sent) {
        section!.querySelector('[data-consult-receipt]')!.textContent =
          'お申し込みは受け付けました。受付完了メールをお送りできなかったため、担当者からのご連絡をお待ちください。';
      }
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'lead_complete', lead_type: '無料相談' });
      form.reset();
      showScreen('complete');
    } catch (reason) {
      sendError.textContent =
        (reason as Error).message || '通信できませんでした。時間をおいて再度お試しください。';
      sending = false;
      sendButton.disabled = false;
      editButton.disabled = false;
      sendButton.textContent = 'この内容で送信する';
    } finally {
      section!.querySelector('.consult-confirm')!.removeAttribute('aria-busy');
    }
  });

  if (preview) {
    const samples = {
      consultation: '無料オンライン相談希望',
      company: '株式会社サンプル',
      name: '山田 太郎',
      url: 'https://example.com',
      email: 'sample@example.com',
      phone: '03-1234-5678',
      message: '競合の〇〇社のサイトを見ている人に広告を出したい。',
      time1: '12:00',
      time2: '13:30',
    };
    Object.entries(samples).forEach(([name, value]) => {
      form.elements[name].value = value;
    });
    const date = new Date(`${form.elements.date1.min}T00:00:00Z`);
    form.elements.date1.value = date.toISOString().slice(0, 10);
    do {
      date.setUTCDate(date.getUTCDate() + 1);
    } while ([0, 6].includes(date.getUTCDay()) || holidays.has(date.toISOString().slice(0, 10)));
    form.elements.date2.value = date.toISOString().slice(0, 10);
    form.elements.consent.checked = true;
    renderSummary();
    const notice = document.createElement('p');
    notice.className = 'consult-preview-notice';
    notice.textContent = 'デザイン確認用のサンプル表示です。実際の送信・メール配信は行いません。';
    section!.querySelector('.top-container')!.prepend(notice);
    // ほかの初期化とフォントの読み込みが落ち着いてから、プレビュー画面へスクロールする。
    window.addEventListener(
      'load',
      () => {
        showScreen(previewScreen!);
      },
      { once: true },
    );
  }
}
