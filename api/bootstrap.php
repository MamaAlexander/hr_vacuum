<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function jsonResponse(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}

function requestJson(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        jsonResponse(['error' => 'Invalid JSON payload.'], 400);
    }

    return $decoded;
}

function requireMethod(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        jsonResponse(['error' => 'Method not allowed.'], 405);
    }
}

function loadConfig(): array
{
    $configPath = __DIR__ . '/config.php';
    if (!is_file($configPath)) {
        jsonResponse([
            'error' => 'Missing api/config.php. Copy api/config.php.example and set database credentials.',
        ], 500);
    }

    $config = require $configPath;
    if (!is_array($config)) {
        jsonResponse(['error' => 'Invalid api/config.php format.'], 500);
    }

    return $config;
}

function database(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = loadConfig();
    $dsn = sprintf(
        'pgsql:host=%s;port=%d;dbname=%s;sslmode=%s',
        $config['host'] ?? '127.0.0.1',
        (int) ($config['port'] ?? 5432),
        $config['database'] ?? '',
        $config['sslmode'] ?? 'prefer'
    );

    try {
        $pdo = new PDO($dsn, (string) ($config['username'] ?? ''), (string) ($config['password'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    } catch (PDOException $exception) {
        jsonResponse([
            'error' => 'Database connection failed.',
            'details' => $exception->getMessage(),
        ], 500);
    }

    return $pdo;
}

function appKey(): string
{
    $config = loadConfig();
    $rawKey = (string) ($config['app_key'] ?? '');

    if ($rawKey === '') {
        $rawKey = hash(
            'sha256',
            implode('|', [
                $config['host'] ?? '',
                $config['database'] ?? '',
                $config['username'] ?? '',
                $config['password'] ?? '',
            ]),
            true
        );
    }

    return strlen($rawKey) === 32 ? $rawKey : hash('sha256', $rawKey, true);
}

function encryptSecret(string $value): string
{
    if ($value === '') {
        return '';
    }

    $cipher = 'aes-256-cbc';
    $ivLength = openssl_cipher_iv_length($cipher);
    $iv = random_bytes($ivLength);
    $encrypted = openssl_encrypt($value, $cipher, appKey(), OPENSSL_RAW_DATA, $iv);

    if (!is_string($encrypted)) {
        jsonResponse(['error' => 'Unable to encrypt secret.'], 500);
    }

    return base64_encode($iv . $encrypted);
}

function decryptSecret(string $value): string
{
    if ($value === '') {
        return '';
    }

    $decoded = base64_decode($value, true);
    if ($decoded === false) {
        return '';
    }

    $cipher = 'aes-256-cbc';
    $ivLength = openssl_cipher_iv_length($cipher);
    $iv = substr($decoded, 0, $ivLength);
    $payload = substr($decoded, $ivLength);
    $decrypted = openssl_decrypt($payload, $cipher, appKey(), OPENSSL_RAW_DATA, $iv);

    return is_string($decrypted) ? $decrypted : '';
}

set_exception_handler(static function (Throwable $exception): void {
    jsonResponse([
        'error' => 'Unhandled API error.',
        'details' => $exception->getMessage(),
    ], 500);
});
