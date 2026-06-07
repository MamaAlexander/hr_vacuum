<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = database();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $statement = $pdo->query(
        'SELECT public_id, name, provider_name, base_url, model_name, api_key_encrypted, temperature, max_results, updated_at
         FROM integration_profiles
         ORDER BY updated_at DESC'
    );

    jsonResponse([
        'items' => array_map(
            static fn (array $item): array => [
                'publicId' => $item['public_id'],
                'name' => $item['name'],
                'providerName' => $item['provider_name'],
                'baseUrl' => $item['base_url'],
                'model' => $item['model_name'],
                'apiKey' => decryptSecret((string) $item['api_key_encrypted']),
                'temperature' => (string) $item['temperature'],
                'maxResults' => (string) $item['max_results'],
                'updatedAt' => $item['updated_at'],
            ],
            $statement->fetchAll()
        ),
    ]);
}

if ($method === 'DELETE') {
    $publicId = trim((string) ($_GET['publicId'] ?? ''));
    if ($publicId === '') {
        jsonResponse(['error' => 'publicId is required.'], 422);
    }

    $statement = $pdo->prepare('DELETE FROM integration_profiles WHERE public_id = :public_id');
    $statement->execute(['public_id' => $publicId]);
    jsonResponse(['deleted' => $statement->rowCount() > 0]);
}

requireMethod('POST');

$payload = requestJson();
$name = trim((string) ($payload['name'] ?? ''));
$providerName = trim((string) ($payload['providerName'] ?? 'OpenRouter'));
$baseUrl = trim((string) ($payload['baseUrl'] ?? ''));
$model = trim((string) ($payload['model'] ?? ''));
$apiKey = trim((string) ($payload['apiKey'] ?? ''));
$temperature = max(0.0, min(1.0, (float) ($payload['temperature'] ?? 0.2)));
$maxResults = max(1, min(50, (int) ($payload['maxResults'] ?? 8)));
$publicId = trim((string) ($payload['publicId'] ?? ''));

if ($name === '' || $baseUrl === '' || $model === '' || $apiKey === '') {
    jsonResponse(['error' => 'name, baseUrl, model and apiKey are required.'], 422);
}

if ($publicId === '') {
    $statement = $pdo->prepare(
        'INSERT INTO integration_profiles (
            name, provider_name, base_url, model_name, api_key_encrypted, temperature, max_results
         ) VALUES (
            :name, :provider_name, :base_url, :model_name, :api_key_encrypted, :temperature, :max_results
         )
         RETURNING public_id, name, provider_name, base_url, model_name, api_key_encrypted, temperature, max_results, updated_at'
    );
    $statement->execute([
        'name' => $name,
        'provider_name' => $providerName,
        'base_url' => $baseUrl,
        'model_name' => $model,
        'api_key_encrypted' => encryptSecret($apiKey),
        'temperature' => $temperature,
        'max_results' => $maxResults,
    ]);
} else {
    $statement = $pdo->prepare(
        'UPDATE integration_profiles
         SET name = :name,
             provider_name = :provider_name,
             base_url = :base_url,
             model_name = :model_name,
             api_key_encrypted = :api_key_encrypted,
             temperature = :temperature,
             max_results = :max_results,
             updated_at = NOW()
         WHERE public_id = :public_id
         RETURNING public_id, name, provider_name, base_url, model_name, api_key_encrypted, temperature, max_results, updated_at'
    );
    $statement->execute([
        'public_id' => $publicId,
        'name' => $name,
        'provider_name' => $providerName,
        'base_url' => $baseUrl,
        'model_name' => $model,
        'api_key_encrypted' => encryptSecret($apiKey),
        'temperature' => $temperature,
        'max_results' => $maxResults,
    ]);

    if ($statement->rowCount() === 0) {
        jsonResponse(['error' => 'Integration profile not found.'], 404);
    }
}

$item = $statement->fetch();

jsonResponse([
    'item' => [
        'publicId' => $item['public_id'],
        'name' => $item['name'],
        'providerName' => $item['provider_name'],
        'baseUrl' => $item['base_url'],
        'model' => $item['model_name'],
        'apiKey' => decryptSecret((string) $item['api_key_encrypted']),
        'temperature' => (string) $item['temperature'],
        'maxResults' => (string) $item['max_results'],
        'updatedAt' => $item['updated_at'],
    ],
], 201);
