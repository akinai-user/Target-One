<?php
// CLI専用。cronから定期実行し、一時失敗したメールとスプレッドシートを再送する。
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit();
}
require __DIR__ . '/delivery.php';
$config = require __DIR__ . '/config.php';
if (!$config['enabled']) {
    exit(0);
}
$pending = 0;
foreach (glob($config['storage_path'] . '/*.json') ?: [] as $path) {
    try {
        $record = formProcess($config, basename($path, '.json'));
        if (in_array(false, $record['delivery'], true)) {
            $pending++;
        }
    } catch (Throwable $error) {
        error_log('Target-One retry failed: ' . basename($path));
        $pending++;
    }
}
echo 'Pending submissions: ' . $pending . PHP_EOL;
