// 日本時間の日付と営業日・相談時間帯のルール。
export const CONSULTATION_TIMES = Array.from(
  { length: 9 },
  (_, index) => `${index + 10}:00～${index + 11}:00`,
);

export function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && dateKey(date) === value ? date : null;
}

export function isBusinessDay(value: string, holidays: ReadonlySet<string>) {
  const date = parseDate(value);
  return !!date && ![0, 6].includes(date.getUTCDay()) && !holidays.has(value);
}

export function minimumBusinessDate(today: string, holidays: ReadonlySet<string>) {
  const date = parseDate(today)!;
  for (let count = 0; count < 3;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isBusinessDay(dateKey(date), holidays)) count++;
  }
  return dateKey(date);
}

export interface ConsultationChoice {
  date: string;
  time: string;
}

export function validateConsultationChoices(
  choices: ConsultationChoice[],
  minimum: string,
  holidays: ReadonlySet<string>,
  maximum = '',
) {
  const errors = new Map<string, string>();
  const selected = new Set<string>();
  choices.forEach(({ date, time }, index) => {
    const number = index + 1;
    const required = index < 2;
    if ((required || time) && !date)
      errors.set(`date${number}`, `第${number}希望の日付を選択してください。`);
    if ((required || date) && !time)
      errors.set(`time${number}`, `第${number}希望の時間帯を選択してください。`);
    if (date && (date < minimum || (maximum && date > maximum) || !isBusinessDay(date, holidays))) {
      errors.set(
        `date${number}`,
        '本日から3営業日以降の、土日祝を除く選択可能な平日をご選択ください。',
      );
    }
    if (time && !CONSULTATION_TIMES.includes(time))
      errors.set(`time${number}`, '選択肢にある時間帯をご選択ください。');
    if (date && time) {
      const key = `${date} ${time}`;
      if (selected.has(key)) errors.set(`time${number}`, '他の希望と異なる日時をご選択ください。');
      selected.add(key);
    }
  });
  return errors;
}

export function unavailableTimes(choices: ConsultationChoice[], index: number) {
  const date = choices[index].date;
  return new Set(
    choices
      .filter((choice, other) => other !== index && date && choice.date === date)
      .map((choice) => choice.time),
  );
}
