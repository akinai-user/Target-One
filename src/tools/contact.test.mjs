import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { environment, renderPage } from '../../build.mjs';
import vm from 'node:vm';
import ts from 'typescript';

test('deployed JS keeps the form setting even when HTML metadata is stale or missing', async () => {
  const source = await readFile(
    new URL('../assets/ts/components/settings.ts', import.meta.url),
    'utf8',
  );
  const script = ts.transpileModule(source.replaceAll('import.meta.env.BASE_URL', '"/"'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  for (const enabled of [true, false]) {
    for (const meta of [null, { content: 'false' }, { content: 'true' }]) {
      const context = {
        exports: {},
        window: {},
        document: { querySelector: () => meta },
        __TARGET_ONE_FORM_ENABLED__: enabled,
        require: (name) =>
          name.endsWith('site.json')
            ? { runtime: { formEnabled: false, endpoint: '/api/contact.php' } }
            : [],
      };
      vm.runInNewContext(script, context);
      context.exports.initSettings();
      assert.equal(context.window.TARGET_ONE_CONFIG.formEnabled, enabled);
      assert.equal(context.window.TARGET_ONE_CONFIG.endpoint, '/api/contact.php');
    }
  }
});

test('PHP delivery safely routes tests, generates receipts and retries only pending channels', async (t) => {
  if (spawnSync('php', ['-v']).error) return t.skip('PHP is not installed');
  const directory = await mkdtemp(path.join(tmpdir(), 'target-one-delivery-'));
  try {
    const result = execFileSync(
      'php',
      [fileURLToPath(new URL('./contact-delivery.test.php', import.meta.url)), directory],
      { encoding: 'utf8', env: { PATH: process.env.PATH } },
    );
    assert.match(result, /recovery passed/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('PHP hosting enables forms while Pages and local development keep them disabled', async () => {
  for (const mode of ['production', 'staging', 'pages', 'development']) {
    const env = environment(mode);
    const html = await renderPage('/', env);
    assert.match(
      html,
      new RegExp(
        `name="target-one-form-enabled" content="${['production', 'staging'].includes(mode)}"`,
      ),
    );
  }
});

test('request thank-you page describes email URL delivery rather than manual dispatch', async () => {
  const html = await renderPage('/request/thanks/', environment('production'));
  assert.match(html, /data-request-receipt/);
  assert.match(html, /ダウンロードURL/);
  assert.doesNotMatch(html, /担当者よりご連絡いたします/);
});

test('server scripts pass PHP syntax validation', async (t) => {
  if (spawnSync('php', ['-v']).error) return t.skip('PHP is not installed');
  for (const name of ['config.php', 'contact.php', 'delivery.php', 'retry.php']) {
    execFileSync('php', ['-l', fileURLToPath(new URL(`../server/api/${name}`, import.meta.url))]);
  }
  const source = await readFile(new URL('../server/api/config.php', import.meta.url), 'utf8');
  assert.match(source, /outsourcing_member01@axisinnovation\.jp/);
});

test('contact endpoint validates input, saves submissions, and accepts duplicate retries once', async (t) => {
  if (spawnSync('php', ['-v']).error) return t.skip('PHP is not installed');
  const directory = await mkdtemp(path.join(tmpdir(), 'target-one-endpoint-'));
  const endpoint = fileURLToPath(new URL('../server/api/contact.php', import.meta.url));
  // strict_modeで認識される既存セッションを用意し、各CLI呼び出しで同じCookieを再現する。
  for (const session of ['test-request', 'test-consult']) {
    await writeFile(path.join(directory, 'sess_' + session), '', { mode: 0o600 });
  }
  const php = `
    session_save_path($argv[1]); session_id($argv[2]);
    $_SERVER = ['REQUEST_METHOD' => $argv[3], 'HTTP_HOST' => 'localhost',
      'HTTP_ORIGIN' => $argv[5], 'CONTENT_LENGTH' => '1000'];
    $_GET = ['token' => '1']; $_POST = json_decode($argv[4], true);
    register_shutdown_function(function () { echo "\\n" . http_response_code(); });
    require $argv[6];
  `;
  const call = (method, data = {}, session = 'test-request', origin = 'http://localhost') => {
    const output = execFileSync(
      'php',
      [
        '-d',
        'sendmail_path=/usr/bin/true',
        '-r',
        php,
        directory,
        session,
        method,
        JSON.stringify(data),
        origin,
        endpoint,
      ],
      {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, FORM_STORAGE_PATH: path.join(directory, 'outbox') },
      },
    );
    const [body, status] = output.trim().split('\n');
    return { body: JSON.parse(body), status: Number(status) };
  };
  try {
    const token = call('GET').body.token;
    const request = {
      token,
      form_type: '資料請求',
      company: 'テスト会社',
      name: '確認太郎',
      email: 'customer@example.com',
      consent: '1',
      industry: ['その他'],
    };
    assert.equal(call('POST', { ...request, consent: '' }).status, 422);
    assert.equal(call('POST', { ...request, industry: [['その他']] }).status, 422);
    assert.equal(call('POST', request, 'test-request', 'https://elsewhere.example').status, 403);
    assert.equal(call('POST', { ...request, website_check: 'spam' }).status, 422);
    const first = call('POST', request);
    assert.equal(first.status, 200);
    assert.equal(first.body.receipt_sent, true);
    const repeated = call('POST', request);
    assert.deepEqual(repeated, first);
    assert.equal(call('POST', { ...request, company: '別の申込' }).status, 429);
    const saved = JSON.parse(
      await readFile(path.join(directory, 'outbox', first.body.submission_id + '.json'), 'utf8'),
    );
    assert.equal(saved.fields.email, 'customer@example.com');
    assert.equal(saved.delivery.notification, true);
    assert.equal(saved.delivery.receipt, true);
    assert.equal(saved.delivery.sheet, false);

    const consultToken = call('GET', {}, 'test-consult').body.token;
    const consultation = {
      ...request,
      token: consultToken,
      form_type: '無料相談',
      form_layout: 'consultation-v2',
      phone: '0312345678',
      url: 'https://example.com',
      consultation: '無料オンライン相談希望',
      date1: '2030-06-03',
      time1: '10:00～11:00',
      date2: '2030-06-04',
      time2: '11:00～12:00',
    };
    assert.equal(
      call('POST', { ...consultation, date1: '2030-06-02' }, 'test-consult').status,
      422,
    );
    const consult = call('POST', consultation, 'test-consult');
    assert.equal(consult.status, 200);
    assert.equal(consult.body.receipt_sent, true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Sheets receiver authenticates, deduplicates and stores formula-like inputs as text', async () => {
  const source = await readFile(new URL('../server/sheets.gs', import.meta.url), 'utf8');
  const rows = [];
  const properties = { FORM_SECRET: 's'.repeat(32), SPREADSHEET_ID: 'test-sheet' };
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (row) => rows.push(row),
    getRange: (row, column) => ({
      getValues: () => [rows[row - 1]],
      setNumberFormat() {
        return this;
      },
      setValues: (values) => rows.push(values[0]),
      createTextFinder: (id) => ({
        matchEntireCell() {
          return this;
        },
        findNext: () => rows.slice(1).find((row) => row[column - 1] === id),
      }),
    }),
  };
  const context = {
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (body) => ({ setMimeType: () => JSON.parse(body) }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => properties[key] }) },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, hasLock: () => true, releaseLock() {} }),
    },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush() {} },
  };
  vm.runInNewContext(source, context);
  const payload = {
    secret: properties.FORM_SECRET,
    id: 'a'.repeat(64),
    received_at: '2026-12-10T12:00:00+09:00',
    test_mode: true,
    fields: {
      form_type: '資料請求',
      company: '=HYPERLINK("https://example.com")',
      phone: '0312345678',
    },
  };
  const post = (data) => context.doPost({ postData: { contents: JSON.stringify(data) } });
  assert.equal(post({ ...payload, secret: 'incorrect' }).success, false);
  assert.equal(rows.length, 0);
  assert.equal(post(payload).success, true);
  assert.equal(rows.length, 2);
  const value = (header) => rows[1][rows[0].indexOf(header)];
  assert.equal(value('テスト送信'), 'テスト');
  assert.equal(value('会社/個人/団体名'), "'" + payload.fields.company);
  assert.equal(value('電話番号'), '0312345678');
  assert.deepEqual(Array.from(rows[0].slice(0, 4)), [
    '受付日時',
    '受付番号',
    '申し込みページ',
    'お問い合わせ種別',
  ]);
  assert.match(value('受付番号'), /^T1-20261210-[A-F0-9]{12}$/);
  for (const header of ['対応状況', '担当者', '確定日時', 'メモ']) assert.equal(value(header), '');
  assert.equal(post(payload).success, true);
  assert.equal(rows.length, 2);
});
