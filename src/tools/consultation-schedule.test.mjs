import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { environment, renderPage } from '../../build.mjs';

const source = await readFile(
  new URL('../assets/ts/components/consultation-schedule.ts', import.meta.url),
  'utf8',
);
const context = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const {
  CONSULTATION_TIMES,
  parseDate,
  isBusinessDay,
  minimumBusinessDate,
  validateConsultationChoices,
  unavailableTimes,
} = context.exports;
const holidays = new Set(
  JSON.parse(await readFile(new URL('../data/holidays.json', import.meta.url), 'utf8')),
);
const choices = [
  { date: '2026-12-09', time: '10:00～11:00' },
  { date: '2026-12-09', time: '11:00～12:00' },
  { date: '', time: '' },
];
const validate = (rows) => validateConsultationChoices(rows, '2026-12-09', holidays, '2030-12-31');

test('consultation slots contain exactly the nine requested hourly ranges', () => {
  assert.deepEqual(
    [...CONSULTATION_TIMES],
    [
      '10:00～11:00',
      '11:00～12:00',
      '12:00～13:00',
      '13:00～14:00',
      '14:00～15:00',
      '15:00～16:00',
      '16:00～17:00',
      '17:00～18:00',
      '18:00～19:00',
    ],
  );
});

test('three-business-day minimum skips weekends and consecutive Japanese holidays', () => {
  assert.equal(minimumBusinessDate('2026-12-04', holidays), '2026-12-09');
  assert.equal(minimumBusinessDate('2026-09-18', holidays), '2026-09-28');
});

test('invalid calendar dates, Saturdays, Sundays, and national holidays are unavailable', () => {
  assert.equal(parseDate('2026-02-30'), null);
  assert.equal(parseDate('not-a-date'), null);
  for (const value of ['2026-12-12', '2026-12-13', '2027-01-01', '2027-01-11', '2026-02-30'])
    assert.equal(isBusinessDay(value, holidays), false, value);
  assert.equal(isBusinessDay('2026-12-09', holidays), true);
});

test('different slots on the same date are accepted; identical date and slot are rejected', () => {
  assert.equal(validate(choices).size, 0);
  const duplicate = choices.map((choice) => ({ ...choice }));
  duplicate[1].time = duplicate[0].time;
  assert.match(validate(duplicate).get('time2'), /異なる日時/);
});

test('date minimum, holiday coverage, and the slot allowlist cannot be bypassed', () => {
  for (const date of ['2026-12-08', '2026-12-12', '2027-01-11', '2031-01-06', '2026-02-30']) {
    assert.ok(validate([{ ...choices[0], date }, choices[1], choices[2]]).has('date1'), date);
  }
  for (const time of ['09:00～10:00', '19:00～20:00', '13:30', '12:00']) {
    assert.ok(validate([{ ...choices[0], time }, choices[1], choices[2]]).has('time1'), time);
  }
});

test('first and second preferences are required; the third is optional but must be a complete pair', () => {
  assert.ok(validate([{ date: '', time: '' }, choices[1], choices[2]]).has('date1'));
  assert.ok(validate([choices[0], { date: '', time: '' }, choices[2]]).has('time2'));
  assert.ok(validate([choices[0], choices[1], { date: '2026-12-10', time: '' }]).has('time3'));
  assert.ok(validate([choices[0], choices[1], { date: '', time: '12:00～13:00' }]).has('date3'));
});

test('time choices disable only slots already used on the same date', () => {
  assert.deepEqual([...unavailableTimes(choices, 0)], ['11:00～12:00']);
  assert.deepEqual([...unavailableTimes(choices, 2)], []);
  assert.deepEqual(
    [...unavailableTimes([choices[0], { ...choices[1], date: '2026-12-10' }, choices[2]], 0)],
    [],
  );
});

test('rendered Top offers all nine slots for all three preferences and contains the requested copy', async () => {
  const html = await renderPage('/', environment('production'));
  for (let index = 1; index <= 3; index++) {
    const select = new RegExp(`<select[^>]*name="time${index}"[^>]*>([\\s\\S]*?)</select>`).exec(
      html,
    );
    assert.ok(select, `time${index}`);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(values, [...CONSULTATION_TIMES]);
  }
  assert.doesNotMatch(html, /type="time"/);
  assert.doesNotMatch(html, /無料で競合分析を申し込む|自社名に検索したとき/);
  assert.match(html, /無料相談を申し込む/);
  assert.match(html, /自発的に検索したとき/);
});

test('requested four pages omit the shared cards; retained sections include the clarification below them', async () => {
  const env = environment('production');
  for (const url of ['/service/', '/features/url/', '/features/area/', '/features/delivery/']) {
    assert.doesNotMatch(await renderPage(url, env), /class="section shared-service"/, url);
  }
  for (const url of [
    '/guide/',
    '/features/analytics/',
    '/features/creative/',
    '/comparison/',
    '/comparison/listing/',
    '/comparison/remarketing/',
    '/comparison/sns/',
    '/how-to-choose/',
  ]) {
    const html = await renderPage(url, env);
    assert.match(html, /競合サイトの訪問者に広告を届ける仕組み/, url);
    assert.match(html, /class="shared-service-note"/, url);
    assert.ok(html.indexOf('class="shared-service-note"') > html.indexOf('月額18,000円から'), url);
    assert.match(
      html,
      /※指定URLに関連する検索・閲覧傾向をもとに広告を配信します。実際の訪問者や個人を特定するものではありません。/,
      url,
    );
  }
  const guide = await renderPage('/guide/', env);
  assert.match(guide, /競合サイトなど、指定したページを見た人/);
  assert.doesNotMatch(guide, /競合サイトなど、特定したページを見た人/);
});

test('PHP and the browser accept exactly the same consultation time ranges', (t) => {
  if (spawnSync('php', ['-v']).error) return t.skip('PHP is not installed');
  const filename = fileURLToPath(new URL('../server/api/consultation-times.php', import.meta.url));
  const result = execFileSync(
    'php',
    ['-r', 'echo json_encode(require $argv[1], JSON_UNESCAPED_UNICODE);', filename],
    { encoding: 'utf8' },
  );
  assert.deepEqual(JSON.parse(result), [...CONSULTATION_TIMES]);
});
