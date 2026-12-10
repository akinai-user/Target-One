<?php
// PHP対応サーバー用。秘密情報はサーバーの環境変数で設定する。
// テスト中は通知・自動返信の両方をテスト宛先へ集約する。
return [
    'enabled' => getenv('FORM_ENABLED') !== 'false',
    'test_mode' => getenv('FORM_TEST_MODE') !== 'false',
    'test_recipient' => getenv('FORM_TEST_RECIPIENT') ?: 'outsourcing_member01@axisinnovation.jp',
    'recipient' => getenv('FORM_RECIPIENT') ?: 'info@target-one.net',
    'from' => getenv('FORM_FROM') ?: 'info@target-one.net',
    'allowed_host' => getenv('FORM_ALLOWED_HOST') ?: '',
    'download_url' => getenv('FORM_DOWNLOAD_URL') ?: '',
    'sheets_url' => getenv('FORM_SHEETS_URL') ?: '',
    'spreadsheet_url' => getenv('FORM_SPREADSHEET_URL') ?: '',
    'sheets_secret' => getenv('FORM_SHEETS_SECRET') ?: '',
    // 公開ルート外に保存する。共有サーバーでは専用の永続ディレクトリを指定する。
    'storage_path' =>
        getenv('FORM_STORAGE_PATH') ?:
        sys_get_temp_dir() . '/target-one-forms-' . substr(hash('sha256', __DIR__), 0, 12),
];
