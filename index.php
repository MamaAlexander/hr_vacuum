<?php

declare(strict_types=1);

$buildIndex = __DIR__ . '/build/index.html';

if (!is_file($buildIndex)) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Frontend build not found.\nRun: npm run build";
    exit;
}

$html = file_get_contents($buildIndex);
if ($html === false) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Unable to read build/index.html";
    exit;
}

$basePath = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
$basePath = rtrim($basePath === '/' ? '' : $basePath, '/');
$baseTag = '<base href="' . htmlspecialchars($basePath . '/build/', ENT_QUOTES, 'UTF-8') . '">';

$html = preg_replace('/<head>/', '<head>' . $baseTag, $html, 1) ?? $html;

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex');
echo $html;
