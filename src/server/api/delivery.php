<?php
declare(strict_types=1);

function formRecipient(array $config, string $customer = ''): string
{
    return $config['test_mode'] ? $config['test_recipient'] : ($customer ?: $config['recipient']);
}

function formConfigurationError(array $config, string $type): ?string
{
    foreach ([$config['from'], formRecipient($config)] as $email) {
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $email)) {
            return 'メール送信設定が完了していません。';
        }
    }
    if (
        $config['download_url'] !== '' &&
        (!filter_var($config['download_url'], FILTER_VALIDATE_URL) ||
            parse_url($config['download_url'], PHP_URL_SCHEME) !== 'https')
    ) {
        return '資料のダウンロードURLの設定をご確認ください。';
    }
    if (!$config['test_mode'] && $type === '資料請求' && $config['download_url'] === '') {
        return '資料請求の受付準備中です。お電話にてお問い合わせください。';
    }
    $sheetsConfigured = $config['sheets_url'] !== '' || $config['sheets_secret'] !== '';
    if (
        $sheetsConfigured &&
        (!preg_match(
            '~^https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec$~',
            $config['sheets_url'],
        ) ||
            strlen($config['sheets_secret']) < 32 ||
            !function_exists('curl_init'))
    ) {
        return '受付連携の設定が完了していません。';
    }
    if (!$config['test_mode'] && !$sheetsConfigured) {
        return '受付連携の準備中です。お電話にてお問い合わせください。';
    }
    return null;
}

function formReceipt(array $record, array $config): array
{
    $fields = $record['fields'];
    $request = $fields['form_type'] === '資料請求';
    $subject = $request ? '資料請求を受け付けました' : '無料相談のお申し込みを受け付けました';
    $intro = $request
        ? "このたびは、Target-Oneの資料をご請求いただき、ありがとうございます。\n以下の内容で受け付けました。\n"
        : 'このたびは、Target-Oneの無料相談（' .
            ($fields['consultation'] ?? '無料相談') .
            "）にお申し込みいただき、ありがとうございます。\n以下の内容で受け付けました。\n\n担当者より、お電話またはメールにて日時確定のご連絡をいたします。\n";
    if ($request) {
        $intro .=
            $config['download_url'] !== ''
                ? "\n下記URLより資料をダウンロードいただけます。\n" . $config['download_url'] . "\n"
                : "\n【テスト送信】資料PDFの受領前のため、ダウンロードURLは未設定です。\n";
    }
    $body =
        $fields['company'] .
        "\n" .
        $fields['name'] .
        " 様\n\n" .
        $intro .
        "\n―― お申し込み内容 ――\n" .
        $record['summary'] .
        "\n※本メールは送信専用です。\nお問い合わせ：050-1780-2231（土日祝除く平日10:00〜18:00）\n\nTarget-One（株式会社AKINAI プロジェクト「ヨコドリ」）\n";
    return ['subject' => '【Target-One】' . $subject, 'body' => $body];
}

function formReference(array $record): string
{
    $date = new DateTimeImmutable($record['received_at']);
    return 'T1-' . $date->format('Ymd') . '-' . strtoupper(substr($record['id'], 0, 12));
}

function formNotification(array $record, array $config): array
{
    $fields = $record['fields'];
    $type = $fields['form_type'];
    $date = new DateTimeImmutable($record['received_at']);
    $body =
        $type .
        "の新しいお申し込みがありました。\n\n受付日時：" .
        $date->format('Y/m/d H:i') .
        "\n受付番号：" .
        formReference($record) .
        "\n申し込みページ：" .
        ($record['page'] ?? 'お問い合わせ') .
        "\n\n" .
        $record['summary'] .
        "\nスプレッドシート：" .
        ($config['spreadsheet_url'] ?: '未設定') .
        "\n";
    // 入力値は件名では1行にまとめ、ヘッダーに改行を混入させない。
    $name = preg_replace('/[\r\n]+/', ' ', $fields['company'] . '／' . $fields['name']);
    return ['subject' => '【' . $type . ' 新規申込】' . $name . ' 様', 'body' => $body];
}

function formMail(array $config, string $to, string $subject, string $body, string $replyTo): bool
{
    if ($config['test_mode']) {
        $subject = '【テスト】' . $subject;
    }
    return mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, [
        'From' => $config['from'],
        'Reply-To' => $replyTo,
        'Content-Type' => 'text/plain; charset=UTF-8',
    ]);
}

function formAppendSheet(array $record, array $config): bool
{
    if (
        !function_exists('curl_init') ||
        !preg_match(
            '~^https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec$~',
            $config['sheets_url'],
        ) ||
        strlen($config['sheets_secret']) < 32
    ) {
        return false;
    }
    // Apps ScriptのContentServiceはgoogleusercontent.comへリダイレクトする。
    // POSTには秘密情報を含むので、リダイレクト先はGETで結果だけを取得する。
    $payload = json_encode(
        [
            'secret' => $config['sheets_secret'],
            'id' => $record['id'],
            'received_at' => $record['received_at'],
            'reference' => formReference($record),
            'page' => $record['page'] ?? 'お問い合わせ',
            'test_mode' => $config['test_mode'],
            'fields' => $record['fields'],
        ],
        JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR,
    );
    $redirect = '';
    $curl = curl_init($config['sheets_url']);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HEADERFUNCTION => static function ($curl, string $header) use (&$redirect): int {
            if (stripos($header, 'Location:') === 0) {
                $redirect = trim(substr($header, 9));
            }
            return strlen($header);
        },
    ]);
    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    if (in_array($status, [301, 302, 303], true)) {
        if (!preg_match('~^https://script\.googleusercontent\.com/~', $redirect)) {
            return false;
        }
        $curl = curl_init($redirect);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $response = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    }
    $result = is_string($response) ? json_decode($response, true) : null;
    return $status === 200 && is_array($result) && ($result['success'] ?? false) === true;
}

function formWriteRecord(string $path, array $record): void
{
    $json = json_encode($record, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $temporary = tempnam(dirname($path), '.submission-');
    if ($temporary === false) {
        throw new RuntimeException('Could not save submission.');
    }
    try {
        chmod($temporary, 0600);
        if (file_put_contents($temporary, $json) !== strlen($json) || !rename($temporary, $path)) {
            throw new RuntimeException('Could not save submission.');
        }
    } finally {
        if (is_file($temporary)) {
            unlink($temporary);
        }
    }
}

// リトライ時も同じ受付IDと配信状態を使い、送信済みメールは重ねて送らない。
function formProcess(
    array $config,
    string $id,
    ?array $newRecord = null,
    ?callable $mailer = null,
    ?callable $sheetWriter = null,
): array {
    if (!preg_match('/^[a-f0-9]{64}$/', $id)) {
        throw new RuntimeException('Invalid submission ID.');
    }
    $directory = $config['storage_path'];
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        throw new RuntimeException('Could not create submission storage.');
    }
    $path = $directory . '/' . $id . '.json';
    if ($newRecord === null && !is_file($path)) {
        throw new RuntimeException('Submission missing.');
    }
    $file = fopen($path . '.lock', 'c+');
    if (!$file) {
        throw new RuntimeException('Could not open submission storage.');
    }
    chmod($path . '.lock', 0600);
    try {
        if (!flock($file, LOCK_EX)) {
            throw new RuntimeException('Could not lock submission.');
        }
        $saved = is_file($path) ? file_get_contents($path) : '';
        $record = $saved !== '' ? json_decode($saved, true, 512, JSON_THROW_ON_ERROR) : $newRecord;
        if (!$record) {
            throw new RuntimeException('Submission missing.');
        }
        // テストで受け付けた内容は、本番へ切り替えた後もテスト宛先だけに送信する。
        $config['test_mode'] = $record['test_mode'];
        $config['test_recipient'] = $record['test_recipient'];
        formWriteRecord($path, $record);
        $mailer ??= 'formMail';
        $sheetWriter ??= 'formAppendSheet';
        $receipt = formReceipt($record, $config);
        $notification = formNotification($record, $config);
        foreach (['notification', 'receipt', 'sheet'] as $channel) {
            if ($record['delivery'][$channel]) {
                continue;
            }
            if ($channel === 'sheet' && $config['sheets_url'] === '') {
                continue;
            }
            // 資料URL未設定の本番メールを再送ワーカーからも送らない。
            if (
                $channel === 'receipt' &&
                !$config['test_mode'] &&
                $record['fields']['form_type'] === '資料請求' &&
                $config['download_url'] === ''
            ) {
                continue;
            }
            try {
                $sent = match ($channel) {
                    'notification' => $mailer(
                        $config,
                        formRecipient($config),
                        $notification['subject'],
                        $notification['body'],
                        $record['fields']['email'],
                    ),
                    'receipt' => $mailer(
                        $config,
                        formRecipient($config, $record['fields']['email']),
                        $receipt['subject'],
                        $receipt['body'],
                        formRecipient($config),
                    ),
                    'sheet' => $sheetWriter($record, $config),
                };
            } catch (Throwable $error) {
                $sent = false;
            }
            $record['delivery'][$channel] = (bool) $sent;
            formWriteRecord($path, $record);
            if (!$sent) {
                error_log('Target-One delivery pending: ' . $id . ' ' . $channel);
            }
        }
        return $record;
    } finally {
        flock($file, LOCK_UN);
        fclose($file);
    }
}
