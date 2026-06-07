<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$version = database()->query('SELECT version()')->fetchColumn();

jsonResponse([
    'status' => 'ok',
    'database' => 'hr_vacuum',
    'serverVersion' => $version,
]);
