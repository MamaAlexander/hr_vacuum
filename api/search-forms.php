<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

requireMethod('GET');

$limit = (int) ($_GET['limit'] ?? 10);
$limit = max(1, min($limit, 20));

$pdo = database();

$listStatement = $pdo->prepare(
    'SELECT public_id, name, vacancy_title, grade, updated_at
     FROM candidate_search_forms
     ORDER BY updated_at DESC
     LIMIT :limit'
);
$listStatement->bindValue('limit', $limit, PDO::PARAM_INT);
$listStatement->execute();

$latestStatement = $pdo->query(
    'SELECT public_id, name, vacancy_title, grade, payload, updated_at
     FROM candidate_search_forms
     ORDER BY updated_at DESC
     LIMIT 1'
);
$latest = $latestStatement->fetch();

jsonResponse([
    'items' => array_map(
        static fn (array $item): array => [
            'publicId' => $item['public_id'],
            'name' => $item['name'],
            'vacancyTitle' => $item['vacancy_title'],
            'grade' => $item['grade'] ?? '',
            'updatedAt' => $item['updated_at'],
        ],
        $listStatement->fetchAll()
    ),
    'latest' => $latest
        ? [
            'publicId' => $latest['public_id'],
            'name' => $latest['name'],
            'vacancyTitle' => $latest['vacancy_title'],
            'grade' => $latest['grade'] ?? '',
            'updatedAt' => $latest['updated_at'],
            'form' => json_decode((string) $latest['payload'], true, 512, JSON_THROW_ON_ERROR),
        ]
        : null,
]);
