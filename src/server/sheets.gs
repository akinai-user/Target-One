// Google Apps Scriptに配置する。サイトの公開フォルダーへはコピーしない。
// スクリプトプロパティ：SPREADSHEET_ID / SHEET_NAME / FORM_SECRET（32文字以上）
// 先頭20列は11/25ワイヤー「④送信後の処理」B22:B41の順。
const FORM_COLUMNS = [
  ['received_at', '受付日時'],
  ['reference', '受付番号'],
  ['page', '申し込みページ'],
  ['consultation', 'お問い合わせ種別'],
  ...[1, 2, 3].flatMap((index) => [
    ['date' + index, '第' + index + '希望日'],
    ['time' + index, '第' + index + '希望時間'],
  ]),
  ['company', '会社/個人/団体名'],
  ['name', 'お名前'],
  ['url', 'HP'],
  ['email', 'メールアドレス'],
  ['phone', '電話番号'],
  ['message', 'ご質問・ご要望・お困りごと'],
  ['status', '対応状況'],
  ['staff', '担当者'],
  ['confirmed', '確定日時'],
  ['memo', 'メモ'],
  // 資料請求と従来の下層フォームの項目は、指定列の後ろに追加する。
  ['form_type', 'フォーム種別'],
  ['industry', '業種'],
  ['area', '配信エリア'],
  ['advertising', 'WEB広告'],
  ['position', '役職'],
  ['source', 'きっかけ'],
  ...[4, 5].flatMap((index) => [
    ['date' + index, '第' + index + '希望日'],
    ['time' + index, '第' + index + '希望時間'],
  ]),
  ['test_mode', 'テスト送信'],
  ['id', '受付ID'],
];

function doPost(event) {
  const json = (value) => ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
  let lock;
  try {
    const content = event.postData.contents;
    if (content.length > 50000) return json({ success: false });
    const payload = JSON.parse(content);
    const properties = PropertiesService.getScriptProperties();
    const secret = properties.getProperty('FORM_SECRET');
    if (!secret || secret.length < 32 || payload.secret !== secret ||
        !/^[a-f0-9]{64}$/.test(payload.id) ||
        typeof payload.received_at !== 'string' ||
        typeof payload.test_mode !== 'boolean' ||
        !payload.fields || !['無料相談', '資料請求'].includes(payload.fields.form_type)) {
      return json({ success: false });
    }
    // =HYPERLINK等を含む入力値は数式として実行せず、そのままテキストとして保存。
    const text = (value) => {
      const string = String(value ?? '');
      return /^[\s]*[=+\-@]/.test(string) ? "'" + string : string;
    };
    const values = {
      ...payload.fields,
      received_at: payload.received_at.slice(0, 16).replace('T', ' ').replace(/-/g, '/'),
      reference: payload.reference || 'T1-' + payload.received_at.slice(0, 10).replace(/-/g, '') + '-' + payload.id.slice(0, 12).toUpperCase(),
      page: payload.page || 'お問い合わせ',
      consultation: payload.fields.consultation || payload.fields.form_type,
      status: '', staff: '', confirmed: '', memo: '',
      test_mode: payload.test_mode ? 'テスト' : '本番',
      id: payload.id,
    };
    const headers = FORM_COLUMNS.map((column) => column[1]);
    const row = FORM_COLUMNS.map(([key]) => text(values[key]));
    const idColumn = headers.indexOf('受付ID') + 1;
    lock = LockService.getScriptLock();
    lock.waitLock(10000);
    const workbook = SpreadsheetApp.openById(properties.getProperty('SPREADSHEET_ID'));
    const name = properties.getProperty('SHEET_NAME') || 'フォーム受付';
    const sheet = workbook.getSheetByName(name) || workbook.insertSheet(name);
    if (sheet.getLastRow() === 0) sheet.appendRow(headers);
    const actualHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (headers.some((header, index) => header !== actualHeaders[index])) {
      return json({ success: false });
    }
    // 同じ受付IDの再送は1行に集約。ロック内で確認・追加し、並列送信にも対応。
    if (sheet.getLastRow() > 1 && sheet.getRange(2, idColumn, sheet.getLastRow() - 1, 1)
      .createTextFinder(payload.id).matchEntireCell(true).findNext()) {
      return json({ success: true });
    }
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    SpreadsheetApp.flush();
    return json({ success: true });
  } catch (error) {
    // 入力値や秘密情報をレスポンスへ含めない。
    return json({ success: false });
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
