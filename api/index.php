<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

jsonResponse([
    'service' => 'hr-vacuum-api',
    'endpoints' => [
        '/api/health.php',
        '/api/search-form.php',
        '/api/search-forms.php',
        '/api/agent-search.php',
        '/api/integration-profiles.php',
        '/api/export-data.php',
    ],
]);
