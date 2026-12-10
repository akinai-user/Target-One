<?php
declare(strict_types=1);
require __DIR__ . '/../server/api/delivery.php';
$config = require __DIR__ . '/../server/api/config.php';
$config['storage_path'] = $argv[1];
function check(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}
function submission(string $id, string $type = '無料相談'): array
{
    return [
        'id' => $id,
        'received_at' => '2026-12-10T12:00:00+09:00',
        'test_mode' => true,
        'test_recipient' => 'outsourcing_member01@axisinnovation.jp',
        'fields' => [
            'form_type' => $type,
            'company' => 'テスト株式会社',
            'name' => '確認太郎',
            'email' => 'customer@example.com',
        ],
        'summary' => "会社名：テスト株式会社\nお名前：確認太郎\n",
        'delivery' => ['notification' => false, 'receipt' => false, 'sheet' => false],
    ];
}
$messages = [];
$mailer = function ($config, $to, $subject, $body, $replyTo) use (&$messages): bool {
    $messages[] = compact('to', 'subject', 'body', 'replyTo');
    return true;
};
check(
    formConfigurationError($config, '無料相談') === null,
    'test config must work before sheet arrives',
);
$id = str_repeat('a', 64);
$record = formProcess($config, $id, submission($id), $mailer);
check(count($messages) === 2, 'notification and receipt');
foreach ($messages as $message) {
    check($message['to'] === $config['test_recipient'], 'all test mail stays with test recipient');
}
check(str_contains($messages[1]['body'], '日時確定のご連絡'), 'consultation receipt');
check(str_contains($messages[1]['body'], '以下の内容で受け付けました。'), 'wireframe receipt text');
check(str_contains($messages[1]['body'], '※本メールは送信専用です。'), 'wireframe receipt footer');
check(
    str_contains($messages[0]['subject'], '【無料相談 新規申込】'),
    'wireframe notification subject',
);
check(
    str_contains($messages[0]['body'], '受付番号：T1-20261210-AAAAAAAAAAAA'),
    'notification reference',
);
check(str_contains($messages[0]['body'], '申し込みページ：'), 'notification source page');
check($record['delivery']['sheet'] === false, 'unconfigured sheet remains queued');
formProcess($config, $id, submission($id), $mailer);
check(count($messages) === 2, 'duplicate submission must not resend successful mail');

$config['sheets_url'] = 'https://script.google.com/macros/s/example/exec';
$config['sheets_secret'] = str_repeat('s', 32);
$config['test_mode'] = false;
$writes = [];
$writer = function ($record, $config) use (&$writes): bool {
    check($config['test_mode'], 'queued tests must remain tests after live switch');
    $writes[] = $record['id'];
    return true;
};
$record = formProcess($config, $id, null, $mailer, $writer);
check(
    count($writes) === 1 && $record['delivery']['sheet'],
    'late sheet connection replays queued row',
);
formProcess($config, $id, null, $mailer, $writer);
check(count($writes) === 1, 'successful sheet writes are not repeated');

check(
    formConfigurationError($config, '資料請求') !== null,
    'live material request needs a real URL',
);
$config['download_url'] = 'https://target-one.net/materials/guide.pdf';
$config['test_mode'] = true;
$request = submission(str_repeat('b', 64), '資料請求');
$receipt = formReceipt($request, $config);
check(
    str_contains($receipt['body'], $config['download_url']),
    'request receipt includes download URL',
);
check(str_contains($receipt['body'], 'テスト株式会社'), 'request receipt includes submission');
$config['download_url'] = '';
check(
    str_contains(formReceipt($request, $config)['body'], 'URLは未設定'),
    'test receipt never invents a material URL',
);

$attempts = 0;
$flakyMailer = function () use (&$attempts): bool {
    return ++$attempts !== 2;
};
$config['sheets_url'] = '';
$requestId = $request['id'];
$failed = formProcess($config, $requestId, $request, $flakyMailer);
check(
    $failed['delivery']['notification'] && !$failed['delivery']['receipt'],
    'one failed channel must not lose accepted record',
);
$recovered = formProcess($config, $requestId, null, $flakyMailer);
check($recovered['delivery']['receipt'] && $attempts === 3, 'retry only failed channel');
check(
    is_file($config['storage_path'] . '/' . $requestId . '.json'),
    'persistent submission record',
);
echo "Delivery routing, receipts, replay, idempotency and recovery passed.\n";
