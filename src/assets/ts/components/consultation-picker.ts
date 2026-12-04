import {
  dateKey,
  isBusinessDay,
  parseDate,
  unavailableTimes,
  type ConsultationChoice,
} from './consultation-schedule';

export function consultationChoices(form: TargetOneForm): ConsultationChoice[] {
  return [1, 2, 3].map((index) => ({
    date: form.elements[`date${index}`].value,
    time: form.elements[`time${index}`].value,
  }));
}

export function initConsultationPicker(form: TargetOneForm) {
  const holidays = new Set(window.TARGET_ONE_HOLIDAYS || []);
  const inputs = [...form.querySelectorAll<HTMLInputElement>('input[type="date"]')];
  const triggers = new Map<HTMLInputElement, HTMLButtonElement>();
  // 同梱の祝日データで判定できる年までに限定する。
  const lastHoliday = [...holidays].sort().at(-1)!;
  const maximum = `${lastHoliday.slice(0, 4)}-12-31`;
  const dialog = document.createElement('dialog');
  dialog.className = 'consult-calendar';
  dialog.setAttribute('aria-labelledby', 'consult-calendar-title');
  dialog.setAttribute('aria-describedby', 'consult-calendar-note');
  dialog.innerHTML = `
    <div class="consult-calendar__header">
      <button type="button" data-calendar-prev aria-label="前の月">‹</button>
      <h2 id="consult-calendar-title" aria-live="polite"></h2>
      <button type="button" data-calendar-next aria-label="次の月">›</button>
    </div>
    <p id="consult-calendar-note">3営業日以降の平日からお選びください。土日祝は選択できません。</p>
    <div class="consult-calendar__week" aria-hidden="true">${['日', '月', '火', '水', '木', '金', '土'].map((day) => `<span>${day}</span>`).join('')}</div>
    <div class="consult-calendar__days" role="group" aria-label="日付"></div>
    <div class="consult-calendar__actions">
      <button type="button" data-calendar-clear>日付をクリア</button>
      <button type="button" data-calendar-close>閉じる</button>
    </div>`;
  document.body.append(dialog);
  const title = dialog.querySelector<HTMLHeadingElement>('h2')!;
  const days = dialog.querySelector<HTMLElement>('.consult-calendar__days')!;
  const previous = dialog.querySelector<HTMLButtonElement>('[data-calendar-prev]')!;
  const next = dialog.querySelector<HTMLButtonElement>('[data-calendar-next]')!;
  let active: HTMLInputElement | null = null;
  let month = new Date();

  const selectable = (value: string) =>
    !!active && value >= active.min && value <= active.max && isBusinessDay(value, holidays);
  const dayButton = (value: string) =>
    days.querySelector<HTMLButtonElement>(`[data-date="${value}"]`);
  function render(focus = '') {
    const year = month.getUTCFullYear();
    const number = month.getUTCMonth();
    title.textContent = `${year}年${number + 1}月`;
    previous.disabled = dateKey(month).slice(0, 7) <= active!.min.slice(0, 7);
    next.disabled = dateKey(month).slice(0, 7) >= active!.max.slice(0, 7);
    days.replaceChildren();
    for (let index = 0; index < month.getUTCDay(); index++) {
      const blank = document.createElement('span');
      blank.setAttribute('aria-hidden', 'true');
      days.append(blank);
    }
    const count = new Date(Date.UTC(year, number + 1, 0)).getUTCDate();
    for (let day = 1; day <= count; day++) {
      const date = new Date(Date.UTC(year, number, day));
      const key = dateKey(date);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = String(day);
      button.dataset.date = key;
      button.disabled = !selectable(key);
      button.tabIndex = -1;
      button.setAttribute(
        'aria-label',
        `${year}年${number + 1}月${day}日（${['日', '月', '火', '水', '木', '金', '土'][date.getUTCDay()]}）`,
      );
      button.setAttribute('aria-pressed', String(key === active!.value));
      days.append(button);
    }
    const initial =
      dayButton(focus || active!.value) ||
      days.querySelector<HTMLButtonElement>('button:not(:disabled)');
    if (initial && !initial.disabled) {
      initial.tabIndex = 0;
      if (focus) initial.focus();
    }
  }
  function changeValue(value: string) {
    active!.value = value;
    active!.setCustomValidity('');
    active!.dispatchEvent(new Event('input', { bubbles: true }));
    active!.dispatchEvent(new Event('change', { bubbles: true }));
    dialog.close();
  }
  previous.addEventListener('click', () => {
    month.setUTCMonth(month.getUTCMonth() - 1);
    render();
  });
  next.addEventListener('click', () => {
    month.setUTCMonth(month.getUTCMonth() + 1);
    render();
  });
  days.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-date]');
    if (button && !button.disabled) changeValue(button.dataset.date!);
  });
  // 矢印で日・週移動、PageUp/PageDownで月移動。休業日は飛ばす。
  days.addEventListener('keydown', (event) => {
    const key = (event as KeyboardEvent).key;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-date]');
    if (
      !button ||
      ![
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'PageUp',
        'PageDown',
        'Home',
        'End',
      ].includes(key)
    )
      return;
    event.preventDefault();
    const date = parseDate(button.dataset.date!)!;
    const forward = ['ArrowRight', 'ArrowDown', 'PageDown', 'End'].includes(key);
    if (key === 'PageUp' || key === 'PageDown') {
      const day = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + (forward ? 1 : -1));
      date.setUTCDate(
        Math.min(
          day,
          new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(),
        ),
      );
    } else {
      const shift = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -7,
        ArrowDown: 7,
        Home: -date.getUTCDay(),
        End: 6 - date.getUTCDay(),
      }[key]!;
      date.setUTCDate(date.getUTCDate() + shift);
    }
    // 日曜・土曜をそれぞれ週の先頭・末尾の営業日へ寄せる。
    const step = key === 'Home' ? 1 : key === 'End' ? -1 : forward ? 1 : -1;
    let value = dateKey(date);
    while (value >= active!.min && value <= active!.max && !selectable(value)) {
      date.setUTCDate(date.getUTCDate() + step);
      value = dateKey(date);
    }
    if (!selectable(value)) return;
    month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    render(value);
  });
  dialog.querySelector('[data-calendar-close]')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-calendar-clear]')!.addEventListener('click', () => changeValue(''));
  dialog.addEventListener('close', () => triggers.get(active!)?.focus());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      dialog.close();
  });

  inputs.forEach((input) => {
    input.max = maximum;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'consult-date-trigger';
    trigger.dataset.dateField = input.name;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-describedby', `${input.name}-error`);
    const sync = () => {
      trigger.textContent = input.value
        ? input.value.replaceAll('-', '/')
        : '日付を選択してください';
      trigger.setAttribute(
        'aria-label',
        `${input.getAttribute('aria-label')}${input.required ? '（必須）' : '（任意）'}：${trigger.textContent}`,
      );
    };
    input.hidden = true;
    input.after(trigger);
    triggers.set(input, trigger);
    input.addEventListener('change', sync);
    trigger.addEventListener('click', () => {
      active = input;
      const value = selectable(input.value) ? input.value : input.min;
      const date = parseDate(value)!;
      month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      render();
      dialog.showModal();
      dayButton(value)?.focus();
    });
    form.addEventListener('reset', () => queueMicrotask(sync));
    sync();
  });

  const refreshTimes = () => {
    const choices = consultationChoices(form);
    [1, 2, 3].forEach((number, index) => {
      const time = form.querySelector<HTMLSelectElement>(`select[name="time${number}"]`)!;
      const unavailable = unavailableTimes(choices, index);
      [...time.options].forEach((option) => {
        option.disabled = !!option.value && unavailable.has(option.value);
      });
    });
  };
  form.addEventListener('change', (event) => {
    const name = (event.target as HTMLInputElement).name;
    const match = /^(?:date|time)([1-3])$/.exec(name);
    if (match) {
      const index = Number(match[1]) - 1;
      const choices = consultationChoices(form);
      if (choices[index].time && unavailableTimes(choices, index).has(choices[index].time)) {
        form.elements[`time${index + 1}`].value = '';
        form.querySelector(`#time${index + 1}-error`)!.textContent =
          '他の希望と重複するため、別の時間帯をご選択ください。';
      } else {
        form.querySelector(`#time${index + 1}-error`)!.textContent = '';
      }
    }
    refreshTimes();
  });
  form.addEventListener('reset', () => queueMicrotask(refreshTimes));
  refreshTimes();
}
