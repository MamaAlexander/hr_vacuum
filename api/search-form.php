<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = database();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $publicId = trim((string) ($_GET['publicId'] ?? ''));

    if ($publicId === '') {
        $statement = $pdo->query(
            'SELECT public_id, name, vacancy_title, grade, payload, updated_at
             FROM candidate_search_forms
             ORDER BY updated_at DESC
             LIMIT 1'
        );
    } else {
        $statement = $pdo->prepare(
            'SELECT public_id, name, vacancy_title, grade, payload, updated_at
             FROM candidate_search_forms
             WHERE public_id = :public_id
             LIMIT 1'
        );
        $statement->execute(['public_id' => $publicId]);
    }

    $item = $statement->fetch();
    if (!$item) {
        jsonResponse(['error' => 'Search form not found.'], 404);
    }

    jsonResponse([
        'item' => [
            'publicId' => $item['public_id'],
            'name' => $item['name'],
            'vacancyTitle' => $item['vacancy_title'],
            'grade' => $item['grade'] ?? '',
            'updatedAt' => $item['updated_at'],
            'form' => json_decode((string) $item['payload'], true, 512, JSON_THROW_ON_ERROR),
        ],
    ]);
}

requireMethod('POST');

$payload = requestJson();
$form = $payload['form'] ?? null;
if (!is_array($form)) {
    jsonResponse(['error' => 'Field "form" is required.'], 422);
}

$vacancyTitle = trim((string) ($form['vacancyTitle'] ?? ''));
if ($vacancyTitle === '') {
    jsonResponse(['error' => 'Vacancy title is required.'], 422);
}

$grade = trim((string) ($form['grade'] ?? ''));
$name = trim((string) ($payload['name'] ?? ''));
if ($name === '') {
    $name = $vacancyTitle . ($grade !== '' ? " / {$grade}" : '');
}

$vacancyMetadata = json_encode([
    'department' => $form['department'] ?? null,
    'reportsTo' => $form['reportsTo'] ?? null,
    'teamScope' => $form['teamScope'] ?? null,
    'openingReason' => $form['openingReason'] ?? null,
    'searchGoal' => $form['searchGoal'] ?? null,
    'locations' => $form['locations'] ?? [],
    'keywords' => $form['keywords'] ?? [],
    'skills' => $form['skills'] ?? [],
    'sources' => $form['sources'] ?? [],
    'domainExperience' => $form['domainExperience'] ?? null,
    'toolsAndSystems' => $form['toolsAndSystems'] ?? null,
    'kpi' => $form['kpi'] ?? null,
    'interviewStages' => $form['interviewStages'] ?? null,
    'sourceNotes' => $form['sourceNotes'] ?? null,
    'candidateSignals' => $form['candidateSignals'] ?? null,
    'outreachTone' => $form['outreachTone'] ?? null,
    'comment' => $form['comment'] ?? null,
], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

$pdo->beginTransaction();

try {
    $vacancyStatement = $pdo->prepare(
        'SELECT id
         FROM vacancies
         WHERE title = :title AND COALESCE(grade, \'\') = COALESCE(:grade, \'\')
         ORDER BY updated_at DESC
         LIMIT 1'
    );
    $vacancyStatement->execute([
        'title' => $vacancyTitle,
        'grade' => $grade,
    ]);
    $vacancyId = $vacancyStatement->fetchColumn();

    if ($vacancyId === false) {
        $insertVacancy = $pdo->prepare(
            'INSERT INTO vacancies (
                title, grade, status, location, remote_format, employment_type,
                salary_min, salary_max, requirements, responsibilities, metadata
             ) VALUES (
                :title, :grade, :status, :location, :remote_format, :employment_type,
                :salary_min, :salary_max, :requirements, :responsibilities, CAST(:metadata AS JSONB)
             )
             RETURNING id'
        );
        $insertVacancy->execute([
            'title' => $vacancyTitle,
            'grade' => $grade !== '' ? $grade : null,
            'status' => 'draft',
            'location' => implode(', ', $form['locations'] ?? []),
            'remote_format' => $form['remoteFormat'] ?? null,
            'employment_type' => $form['employmentType'] ?? null,
            'salary_min' => ($form['salaryMin'] ?? '') !== '' ? $form['salaryMin'] : null,
            'salary_max' => ($form['salaryMax'] ?? '') !== '' ? $form['salaryMax'] : null,
            'requirements' => $form['mandatoryRequirements'] ?? null,
            'responsibilities' => $form['responsibilities'] ?? null,
            'metadata' => $vacancyMetadata,
        ]);
        $vacancyId = (int) $insertVacancy->fetchColumn();
    } else {
        $updateVacancy = $pdo->prepare(
            'UPDATE vacancies
             SET location = :location,
                 remote_format = :remote_format,
                 employment_type = :employment_type,
                 salary_min = :salary_min,
                 salary_max = :salary_max,
                 requirements = :requirements,
                 responsibilities = :responsibilities,
                 metadata = CAST(:metadata AS JSONB),
                 updated_at = NOW()
             WHERE id = :id'
        );
        $updateVacancy->execute([
            'id' => $vacancyId,
            'location' => implode(', ', $form['locations'] ?? []),
            'remote_format' => $form['remoteFormat'] ?? null,
            'employment_type' => $form['employmentType'] ?? null,
            'salary_min' => ($form['salaryMin'] ?? '') !== '' ? $form['salaryMin'] : null,
            'salary_max' => ($form['salaryMax'] ?? '') !== '' ? $form['salaryMax'] : null,
            'requirements' => $form['mandatoryRequirements'] ?? null,
            'responsibilities' => $form['responsibilities'] ?? null,
            'metadata' => $vacancyMetadata,
        ]);
    }

    $formJson = json_encode($form, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $publicId = trim((string) ($payload['publicId'] ?? ''));

    if ($publicId === '') {
        $statement = $pdo->prepare(
            'INSERT INTO candidate_search_forms (name, vacancy_id, vacancy_title, grade, payload)
             VALUES (:name, :vacancy_id, :vacancy_title, :grade, CAST(:payload AS JSONB))
             RETURNING public_id, name, vacancy_title, grade, updated_at'
        );
        $statement->execute([
            'name' => $name,
            'vacancy_id' => $vacancyId,
            'vacancy_title' => $vacancyTitle,
            'grade' => $grade !== '' ? $grade : null,
            'payload' => $formJson,
        ]);
    } else {
        $statement = $pdo->prepare(
            'UPDATE candidate_search_forms
             SET name = :name,
                 vacancy_id = :vacancy_id,
                 vacancy_title = :vacancy_title,
                 grade = :grade,
                 payload = CAST(:payload AS JSONB),
                 updated_at = NOW()
             WHERE public_id = :public_id
             RETURNING public_id, name, vacancy_title, grade, updated_at'
        );
        $statement->execute([
            'public_id' => $publicId,
            'name' => $name,
            'vacancy_id' => $vacancyId,
            'vacancy_title' => $vacancyTitle,
            'grade' => $grade !== '' ? $grade : null,
            'payload' => $formJson,
        ]);

        if ($statement->rowCount() === 0) {
            $statement = $pdo->prepare(
                'INSERT INTO candidate_search_forms (name, vacancy_id, vacancy_title, grade, payload)
                 VALUES (:name, :vacancy_id, :vacancy_title, :grade, CAST(:payload AS JSONB))
                 RETURNING public_id, name, vacancy_title, grade, updated_at'
            );
            $statement->execute([
                'name' => $name,
                'vacancy_id' => $vacancyId,
                'vacancy_title' => $vacancyTitle,
                'grade' => $grade !== '' ? $grade : null,
                'payload' => $formJson,
            ]);
        }
    }

    $saved = $statement->fetch();
    $pdo->commit();
} catch (Throwable $exception) {
    $pdo->rollBack();
    throw $exception;
}

jsonResponse([
    'item' => [
        'publicId' => $saved['public_id'],
        'name' => $saved['name'],
        'vacancyTitle' => $saved['vacancy_title'],
        'grade' => $saved['grade'] ?? '',
        'updatedAt' => $saved['updated_at'],
    ],
], 201);
