<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$pdo = database();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    requireMethod('GET');

    $formPublicId = trim((string) ($_GET['formPublicId'] ?? ''));
    if ($formPublicId === '') {
        jsonResponse(['items' => []]);
    }

    $statement = $pdo->prepare(<<<'SQL'
SELECT
    runs.public_id,
    runs.provider_name,
    runs.model_name,
    runs.status,
    runs.results_count,
    runs.error_message,
    runs.created_at,
    runs.updated_at,
    COALESCE(
        json_agg(
            json_build_object(
                'publicId', leads.public_id,
                'candidateId', leads.candidate_id,
                'source', leads.source,
                'sourceUrl', leads.source_url,
                'fullName', COALESCE(leads.full_name, ''),
                'headline', COALESCE(leads.headline, ''),
                'location', COALESCE(leads.location, ''),
                'summary', COALESCE(leads.summary, ''),
                'matchScore', COALESCE(leads.match_score, 0),
                'contacts', leads.contacts,
                'signals', leads.signals,
                'risks', leads.risks,
                'metadata', leads.metadata
            )
            ORDER BY leads.match_score DESC NULLS LAST, leads.id ASC
        ) FILTER (WHERE leads.id IS NOT NULL),
        '[]'::json
    ) AS leads
FROM agent_search_runs runs
INNER JOIN candidate_search_forms forms ON forms.id = runs.search_form_id
LEFT JOIN agent_candidate_leads leads ON leads.run_id = runs.id
WHERE forms.public_id = :public_id
GROUP BY runs.id
ORDER BY runs.created_at DESC
LIMIT 8
SQL
    );
    $statement->execute(['public_id' => $formPublicId]);

    jsonResponse([
        'items' => array_map(
            static fn (array $item): array => [
                'publicId' => $item['public_id'],
                'providerName' => $item['provider_name'],
                'modelName' => $item['model_name'],
                'status' => $item['status'],
                'resultsCount' => (int) $item['results_count'],
                'errorMessage' => $item['error_message'],
                'createdAt' => $item['created_at'],
                'updatedAt' => $item['updated_at'],
                'leads' => json_decode((string) $item['leads'], true, 512, JSON_THROW_ON_ERROR),
            ],
            $statement->fetchAll()
        ),
    ]);
}

requireMethod('POST');

$payload = requestJson();
$runtime = $payload['runtime'] ?? null;
$formPublicId = trim((string) ($payload['formPublicId'] ?? ''));
$form = $payload['form'] ?? null;

if (!is_array($runtime)) {
    jsonResponse(['error' => 'Field "runtime" is required.'], 422);
}

if (!is_array($form)) {
    if ($formPublicId === '') {
        jsonResponse(['error' => 'Either "form" or "formPublicId" is required.'], 422);
    }

    $formRecord = findSearchForm($pdo, $formPublicId);
    $form = $formRecord['form'];
} else {
    $formRecord = $formPublicId !== '' ? findSearchForm($pdo, $formPublicId, false) : null;
}

$vacancyTitle = trim((string) ($form['vacancyTitle'] ?? ''));
if ($vacancyTitle === '') {
    jsonResponse(['error' => 'Vacancy title is required.'], 422);
}

$baseUrl = trim((string) ($runtime['baseUrl'] ?? ''));
$model = trim((string) ($runtime['model'] ?? ''));
$apiKey = trim((string) ($runtime['apiKey'] ?? ''));
$temperature = (float) ($runtime['temperature'] ?? 0.2);
$maxResults = (int) ($runtime['maxResults'] ?? 8);

if ($baseUrl === '' || $model === '' || $apiKey === '') {
    jsonResponse(['error' => 'baseUrl, model and apiKey are required.'], 422);
}

$maxResults = max(3, min($maxResults, 20));
$temperature = max(0.0, min($temperature, 1.0));

$queries = buildSearchQueries($form);
$webResults = collectSearchResults($form, $queries, 24);

if ($webResults === []) {
    jsonResponse(['error' => 'No public search results were collected for this form.'], 404);
}

$ranked = rankWithModel($baseUrl, $apiKey, $model, $temperature, $maxResults, $form, $queries, $webResults);
$leads = normalizeLeads($ranked['candidates'] ?? [], $webResults, $maxResults);

$pdo->beginTransaction();

try {
    $runStatement = $pdo->prepare(
        'INSERT INTO agent_search_runs (
            search_form_id, vacancy_id, provider_name, model_name, status, query_payload, results_count
         ) VALUES (
            :search_form_id, :vacancy_id, :provider_name, :model_name, :status, CAST(:query_payload AS JSONB), :results_count
         )
         RETURNING id, public_id, created_at, updated_at'
    );
    $runStatement->execute([
        'search_form_id' => $formRecord['id'] ?? null,
        'vacancy_id' => $formRecord['vacancy_id'] ?? null,
        'provider_name' => normalizeProviderName($baseUrl),
        'model_name' => $model,
        'status' => 'completed',
        'query_payload' => json_encode([
            'queries' => $queries,
            'resultPool' => count($webResults),
        ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        'results_count' => count($leads),
    ]);
    $run = $runStatement->fetch();
    $runId = (int) $run['id'];

    $insertCandidate = $pdo->prepare(
        'INSERT INTO candidates (
            full_name, current_title, location, summary, source, source_url, metadata
         ) VALUES (
            :full_name, :current_title, :location, :summary, :source, :source_url, CAST(:metadata AS JSONB)
         )
         RETURNING id'
    );

    $insertContact = $pdo->prepare(
        'INSERT INTO contacts (candidate_id, contact_type, contact_value, is_primary)
         VALUES (:candidate_id, :contact_type, :contact_value, :is_primary)'
    );

    $insertLead = $pdo->prepare(
        'INSERT INTO agent_candidate_leads (
            run_id, candidate_id, source, source_url, full_name, headline, location, summary,
            match_score, contacts, signals, risks, metadata
         ) VALUES (
            :run_id, :candidate_id, :source, :source_url, :full_name, :headline, :location, :summary,
            :match_score, CAST(:contacts AS JSONB), CAST(:signals AS JSONB), CAST(:risks AS JSONB), CAST(:metadata AS JSONB)
         )
         RETURNING public_id'
    );

    $savedLeads = [];

    foreach ($leads as $lead) {
        $metadata = [
            'query' => $lead['query'],
            'snippet' => $lead['snippet'],
            'resultTitle' => $lead['resultTitle'],
            'matchReason' => $lead['matchReason'],
        ];

        $insertCandidate->execute([
            'full_name' => $lead['fullName'],
            'current_title' => $lead['headline'],
            'location' => $lead['location'] !== '' ? $lead['location'] : null,
            'summary' => $lead['summary'],
            'source' => $lead['source'],
            'source_url' => $lead['sourceUrl'],
            'metadata' => json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);
        $candidateId = (int) $insertCandidate->fetchColumn();

        foreach ($lead['contacts'] as $index => $contact) {
            $value = trim((string) ($contact['value'] ?? ''));
            if ($value === '') {
                continue;
            }

            $insertContact->execute([
                'candidate_id' => $candidateId,
                'contact_type' => trim((string) ($contact['type'] ?? 'other')) ?: 'other',
                'contact_value' => $value,
                'is_primary' => $index === 0,
            ]);
        }

        $insertLead->execute([
            'run_id' => $runId,
            'candidate_id' => $candidateId,
            'source' => $lead['source'],
            'source_url' => $lead['sourceUrl'],
            'full_name' => $lead['fullName'],
            'headline' => $lead['headline'],
            'location' => $lead['location'] !== '' ? $lead['location'] : null,
            'summary' => $lead['summary'],
            'match_score' => $lead['matchScore'],
            'contacts' => json_encode($lead['contacts'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'signals' => json_encode($lead['signals'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'risks' => json_encode($lead['risks'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'metadata' => json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);

        $savedLeads[] = [
            'publicId' => $insertLead->fetchColumn(),
            'candidateId' => $candidateId,
            'source' => $lead['source'],
            'sourceUrl' => $lead['sourceUrl'],
            'fullName' => $lead['fullName'],
            'headline' => $lead['headline'],
            'location' => $lead['location'],
            'summary' => $lead['summary'],
            'matchScore' => $lead['matchScore'],
            'contacts' => $lead['contacts'],
            'signals' => $lead['signals'],
            'risks' => $lead['risks'],
            'metadata' => $metadata,
        ];
    }

    $pdo->commit();
} catch (Throwable $exception) {
    $pdo->rollBack();
    throw $exception;
}

jsonResponse([
    'run' => [
        'publicId' => $run['public_id'],
        'providerName' => normalizeProviderName($baseUrl),
        'modelName' => $model,
        'status' => 'completed',
        'resultsCount' => count($savedLeads),
        'errorMessage' => null,
        'createdAt' => $run['created_at'],
        'updatedAt' => $run['updated_at'],
        'leads' => $savedLeads,
    ],
    'queries' => $queries,
]);

function findSearchForm(PDO $pdo, string $publicId, bool $require = true): ?array
{
    $statement = $pdo->prepare(
        'SELECT id, vacancy_id, payload
         FROM candidate_search_forms
         WHERE public_id = :public_id
         LIMIT 1'
    );
    $statement->execute(['public_id' => $publicId]);
    $record = $statement->fetch();

    if (!$record) {
        if ($require) {
            jsonResponse(['error' => 'Search form not found. Save the form before running history-based search.'], 404);
        }

        return null;
    }

    return [
        'id' => (int) $record['id'],
        'vacancy_id' => $record['vacancy_id'] !== null ? (int) $record['vacancy_id'] : null,
        'form' => json_decode((string) $record['payload'], true, 512, JSON_THROW_ON_ERROR),
    ];
}

function buildSearchQueries(array $form): array
{
    $title = trim((string) ($form['vacancyTitle'] ?? ''));
    $grade = trim((string) ($form['grade'] ?? ''));
    $keywords = array_slice(array_values(array_filter($form['keywords'] ?? [], 'is_string')), 0, 4);
    $skills = array_slice(array_values(array_filter($form['skills'] ?? [], 'is_string')), 0, 4);
    $locations = array_slice(array_values(array_filter($form['locations'] ?? [], 'is_string')), 0, 2);
    $companies = array_slice(array_values(array_filter($form['companies'] ?? [], 'is_string')), 0, 3);
    $sources = array_values(array_filter($form['sources'] ?? [], 'is_string'));
    $sourceMap = [
        'LinkedIn' => 'site:linkedin.com/in',
        'hh.ru' => 'site:hh.ru/resume',
        'Habr Career' => 'site:career.habr.com',
        'GitHub' => 'site:github.com',
        'Telegram' => 'site:t.me',
        'Indeed' => 'site:indeed.com',
        'Xing' => 'site:xing.com/profile',
        'Behance' => 'site:behance.net',
        'Dribbble' => 'site:dribbble.com',
        'SuperJob' => 'site:superjob.ru/resume',
    ];

    $sourceFilters = [];
    foreach ($sources as $source) {
        if (isset($sourceMap[$source])) {
            $sourceFilters[] = $sourceMap[$source];
        }
    }
    if ($sourceFilters === []) {
        $sourceFilters = ['site:linkedin.com/in', 'site:hh.ru/resume', 'site:github.com'];
    }

    $role = trim($title . ' ' . $grade);
    $queryParts = array_filter(array_merge([$role], $keywords, $skills));
    $base = implode(' ', array_slice($queryParts, 0, 5));
    $locationPart = $locations !== [] ? implode(' OR ', $locations) : '';
    $companyPart = $companies !== [] ? implode(' OR ', $companies) : '';

    $queries = [];
    foreach (array_slice($sourceFilters, 0, 4) as $sourceFilter) {
        $queries[] = trim(sprintf('%s %s %s', $sourceFilter, $base, $locationPart));
        if ($companyPart !== '') {
            $queries[] = trim(sprintf('%s %s (%s)', $sourceFilter, $base, $companyPart));
        }
    }

    return array_values(array_slice(array_unique(array_filter($queries)), 0, 8));
}

function collectSearchResults(array $form, array $queries, int $limit): array
{
    $results = [];
    $seenUrls = [];
    $githubSeed = collectGithubProfilesFromForm($form, $limit);
    foreach ($githubSeed as $item) {
        $url = trim((string) ($item['url'] ?? ''));
        if ($url === '' || isset($seenUrls[$url])) {
            continue;
        }

        $seenUrls[$url] = true;
        $results[] = $item;

        if (count($results) >= $limit) {
            return $results;
        }
    }

    foreach ($queries as $query) {
        $items = array_merge(bingSearch($query), duckDuckGoSearch($query));
        foreach ($items as $item) {
            $url = trim((string) ($item['url'] ?? ''));
            if ($url === '' || isset($seenUrls[$url])) {
                continue;
            }

            $seenUrls[$url] = true;
            $item['query'] = $query;
            $results[] = $item;

            if (count($results) >= $limit) {
                return $results;
            }
        }
    }

    return $results;
}

function collectGithubProfilesFromForm(array $form, int $limit): array
{
    $skills = array_slice(array_values(array_filter($form['skills'] ?? [], 'is_string')), 0, 2);
    $locations = array_slice(array_values(array_filter($form['locations'] ?? [], 'is_string')), 0, 1);
    $title = trim((string) ($form['vacancyTitle'] ?? ''));
    $titleLower = mb_strtolower($title);
    $roleHint = str_contains($titleLower, 'analyst') ? '"product analyst"' : '"' . trim($title) . '"';

    $queryParts = array_filter(array_merge([$roleHint], $skills));
    if ($locations !== []) {
        $queryParts[] = 'location:' . $locations[0];
    }

    $query = implode(' ', $queryParts);
    if ($query === '') {
        return [];
    }

    $url = 'https://api.github.com/search/users?q=' . rawurlencode($query) . '&per_page=' . max(3, min($limit, 10));
    $response = httpRequest($url, [
        'User-Agent: hr-vacuum-agent',
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
    ]);

    $decoded = json_decode($response, true);
    if (!is_array($decoded) || !is_array($decoded['items'] ?? null)) {
        return [];
    }

    $results = [];
    foreach ($decoded['items'] as $user) {
        if (!is_array($user) || trim((string) ($user['html_url'] ?? '')) === '') {
            continue;
        }

        $profile = fetchGithubProfile((string) $user['url']);
        $title = trim((string) ($profile['name'] ?? '')) ?: trim((string) ($user['login'] ?? ''));
        $bio = trim((string) ($profile['bio'] ?? ''));
        $location = trim((string) ($profile['location'] ?? ''));
        $contacts = [];
        if (trim((string) ($profile['email'] ?? '')) !== '') {
            $contacts[] = [
                'type' => 'email',
                'value' => trim((string) $profile['email']),
            ];
        }
        if (trim((string) ($profile['blog'] ?? '')) !== '') {
            $contacts[] = [
                'type' => 'other',
                'value' => trim((string) $profile['blog']),
            ];
        }

        $results[] = [
            'url' => (string) $user['html_url'],
            'title' => $title . ($bio !== '' ? ' | ' . $bio : ''),
            'snippet' => $bio !== '' ? $bio : 'GitHub public profile',
            'source' => 'GitHub',
            'query' => $query,
            'prefilledContacts' => $contacts,
            'prefilledLocation' => $location,
        ];
    }

    return $results;
}

function fetchGithubProfile(string $apiUrl): array
{
    $response = httpRequest($apiUrl, [
        'User-Agent: hr-vacuum-agent',
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
    ]);

    $decoded = json_decode($response, true);
    return is_array($decoded) ? $decoded : [];
}

function bingSearch(string $query): array
{
    $url = 'https://www.bing.com/search?format=rss&q=' . rawurlencode($query);
    $xml = httpRequest($url, [
        'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept: application/rss+xml, application/xml;q=0.9, text/xml;q=0.8',
    ]);

    if ($xml === '') {
        return [];
    }

    $rss = @simplexml_load_string($xml);
    if (!$rss || !isset($rss->channel->item)) {
        return [];
    }

    $items = [];
    foreach ($rss->channel->item as $item) {
        $link = trim((string) ($item->link ?? ''));
        $title = trim((string) ($item->title ?? ''));
        $description = trim(html_entity_decode((string) ($item->description ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'));

        if ($link === '' || $title === '') {
            continue;
        }

        $items[] = [
            'url' => $link,
            'title' => $title,
            'snippet' => $description,
            'source' => inferSource($link),
        ];
    }

    return $items;
}

function duckDuckGoSearch(string $query): array
{
    $url = 'https://html.duckduckgo.com/html/?q=' . rawurlencode($query);
    $html = httpRequest($url, [
        'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    ]);

    if ($html === '') {
        return [];
    }

    if (str_contains($html, 'anomaly-modal__title') || str_contains($html, 'bots use DuckDuckGo too')) {
        return [];
    }

    libxml_use_internal_errors(true);
    $document = new DOMDocument();
    if (!$document->loadHTML($html)) {
        return [];
    }

    $xpath = new DOMXPath($document);
    $nodes = $xpath->query("//div[contains(@class,'result')]");
    $items = [];

    if ($nodes === false) {
        return [];
    }

    foreach ($nodes as $node) {
        $linkNode = $xpath->query(".//a[contains(@class,'result__a')]", $node)?->item(0);
        if (!$linkNode instanceof DOMElement) {
            continue;
        }

        $href = trim((string) $linkNode->getAttribute('href'));
        $title = trim((string) $linkNode->textContent);
        $snippetNode = $xpath->query(".//*[contains(@class,'result__snippet')]", $node)?->item(0);
        $snippet = $snippetNode ? trim((string) $snippetNode->textContent) : '';
        $resolved = resolveDuckDuckGoUrl($href);

        if ($resolved === '' || $title === '') {
            continue;
        }

        $items[] = [
            'url' => $resolved,
            'title' => $title,
            'snippet' => $snippet,
            'source' => inferSource($resolved),
        ];
    }

    return $items;
}

function rankWithModel(
    string $baseUrl,
    string $apiKey,
    string $model,
    float $temperature,
    int $maxResults,
    array $form,
    array $queries,
    array $webResults
): array {
    $endpoint = rtrim($baseUrl, '/');
    if (!str_ends_with($endpoint, '/chat/completions')) {
        $endpoint .= '/chat/completions';
    }

    $systemPrompt = <<<'PROMPT'
You are an HR sourcing agent. Evaluate public search results and return only candidate-like profiles relevant to the vacancy.
Return valid JSON with this shape:
{
  "candidates": [
    {
      "sourceUrl": "https://...",
      "fullName": "string",
      "headline": "string",
      "location": "string",
      "summary": "string",
      "matchScore": 0-100,
      "matchReason": "string",
      "signals": ["string"],
      "risks": ["string"],
      "contacts": [{"type":"email|telegram|linkedin|github|other","value":"string"}]
    }
  ]
}
Rules:
- Use only URLs present in the provided result pool.
- Do not invent contacts. If no public contact is visible, return an empty array.
- Prefer candidates over company pages, vacancies, blog posts, agencies, and aggregators.
- Ignore results that clearly are not people profiles or resumes.
- Keep at most the requested number of candidates.
PROMPT;

    $userPayload = [
        'vacancy' => [
            'title' => $form['vacancyTitle'] ?? '',
            'grade' => $form['grade'] ?? '',
            'keywords' => $form['keywords'] ?? [],
            'skills' => $form['skills'] ?? [],
            'locations' => $form['locations'] ?? [],
            'companies' => $form['companies'] ?? [],
            'industries' => $form['industries'] ?? [],
            'languages' => $form['languages'] ?? [],
            'mandatoryRequirements' => $form['mandatoryRequirements'] ?? '',
            'candidateSignals' => $form['candidateSignals'] ?? '',
            'redFlags' => $form['redFlags'] ?? '',
            'domainExperience' => $form['domainExperience'] ?? '',
        ],
        'searchQueries' => $queries,
        'maxCandidates' => $maxResults,
        'resultPool' => $webResults,
    ];

    $body = json_encode([
        'model' => $model,
        'temperature' => $temperature,
        'response_format' => ['type' => 'json_object'],
        'messages' => [
            ['role' => 'system', 'content' => $systemPrompt],
            ['role' => 'user', 'content' => json_encode($userPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)],
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

    $response = httpRequest($endpoint, [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $apiKey,
    ], 'POST', $body);

    $decoded = json_decode($response, true);
    if (!is_array($decoded)) {
        jsonResponse(['error' => 'Model API returned invalid JSON.'], 502);
    }

    $content = $decoded['choices'][0]['message']['content'] ?? null;
    if (!is_string($content) || trim($content) === '') {
        jsonResponse(['error' => 'Model API returned an empty completion.'], 502);
    }

    $json = extractJsonObject($content);
    $payload = json_decode($json, true);
    if (!is_array($payload)) {
        jsonResponse([
            'error' => 'Model completion was not valid JSON.',
            'details' => $content,
        ], 502);
    }

    return $payload;
}

function normalizeLeads(array $candidates, array $webResults, int $maxResults): array
{
    $resultIndex = [];
    foreach ($webResults as $result) {
        $resultIndex[$result['url']] = $result;
    }

    $leads = [];
    foreach ($candidates as $candidate) {
        if (!is_array($candidate)) {
            continue;
        }

        $sourceUrl = trim((string) ($candidate['sourceUrl'] ?? ''));
        if ($sourceUrl === '' || !isset($resultIndex[$sourceUrl])) {
            continue;
        }

        $result = $resultIndex[$sourceUrl];
        $contacts = [];
        foreach (($candidate['contacts'] ?? []) as $contact) {
            if (!is_array($contact)) {
                continue;
            }
            $value = trim((string) ($contact['value'] ?? ''));
            if ($value === '') {
                continue;
            }
            $contacts[] = [
                'type' => trim((string) ($contact['type'] ?? 'other')) ?: 'other',
                'value' => $value,
            ];
        }

        $leads[] = [
            'source' => $result['source'],
            'sourceUrl' => $sourceUrl,
            'fullName' => trim((string) ($candidate['fullName'] ?? '')) ?: extractCandidateName((string) $result['title']),
            'headline' => trim((string) ($candidate['headline'] ?? '')) ?: (string) $result['title'],
            'location' => trim((string) ($candidate['location'] ?? '')) ?: trim((string) ($result['prefilledLocation'] ?? '')),
            'summary' => trim((string) ($candidate['summary'] ?? '')) ?: (string) $result['snippet'],
            'matchScore' => max(0, min(100, (float) ($candidate['matchScore'] ?? 0))),
            'matchReason' => trim((string) ($candidate['matchReason'] ?? '')),
            'signals' => array_values(array_filter($candidate['signals'] ?? [], 'is_string')),
            'risks' => array_values(array_filter($candidate['risks'] ?? [], 'is_string')),
            'contacts' => $contacts !== [] ? $contacts : array_values(array_filter($result['prefilledContacts'] ?? [], 'is_array')),
            'query' => $result['query'],
            'snippet' => $result['snippet'],
            'resultTitle' => $result['title'],
        ];
    }

    usort($leads, static fn (array $a, array $b): int => $b['matchScore'] <=> $a['matchScore']);

    return array_slice($leads, 0, $maxResults);
}

function extractCandidateName(string $title): string
{
    $clean = trim(preg_replace('/\s+/', ' ', $title) ?? $title);
    $parts = preg_split('/[|\-–•]/u', $clean);
    return trim((string) ($parts[0] ?? $clean));
}

function resolveDuckDuckGoUrl(string $href): string
{
    if ($href === '') {
        return '';
    }

    if (str_starts_with($href, '//')) {
        return 'https:' . $href;
    }

    if (str_starts_with($href, 'http://') || str_starts_with($href, 'https://')) {
        return $href;
    }

    if (str_starts_with($href, '/l/?uddg=')) {
        parse_str(parse_url($href, PHP_URL_QUERY) ?? '', $query);
        return isset($query['uddg']) ? urldecode((string) $query['uddg']) : '';
    }

    return '';
}

function inferSource(string $url): string
{
    $host = strtolower((string) parse_url($url, PHP_URL_HOST));
    if (str_contains($host, 'linkedin.com')) return 'LinkedIn';
    if (str_contains($host, 'hh.ru')) return 'hh.ru';
    if (str_contains($host, 'career.habr.com')) return 'Habr Career';
    if (str_contains($host, 'github.com')) return 'GitHub';
    if (str_contains($host, 't.me')) return 'Telegram';
    if (str_contains($host, 'superjob.ru')) return 'SuperJob';
    if (str_contains($host, 'indeed.com')) return 'Indeed';
    if (str_contains($host, 'xing.com')) return 'Xing';
    if (str_contains($host, 'behance.net')) return 'Behance';
    if (str_contains($host, 'dribbble.com')) return 'Dribbble';
    return $host !== '' ? $host : 'web';
}

function normalizeProviderName(string $baseUrl): string
{
    $host = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
    if ($host === '') {
        return 'openai-compatible';
    }

    return $host;
}

function extractJsonObject(string $content): string
{
    $trimmed = trim($content);
    if (str_starts_with($trimmed, '```')) {
        $trimmed = preg_replace('/^```(?:json)?\s*|\s*```$/u', '', $trimmed) ?? $trimmed;
    }

    $start = strpos($trimmed, '{');
    $end = strrpos($trimmed, '}');
    if ($start === false || $end === false || $end <= $start) {
        return $trimmed;
    }

    return substr($trimmed, $start, $end - $start + 1);
}

function httpRequest(string $url, array $headers = [], string $method = 'GET', ?string $body = null): string
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_CONNECTTIMEOUT => 12,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);

    if ($body !== null) {
        curl_setopt($handle, CURLOPT_POSTFIELDS, $body);
    }

    $response = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $error = curl_error($handle);
    curl_close($handle);

    if ($response === false) {
        jsonResponse([
            'error' => 'HTTP request failed.',
            'details' => $error,
            'url' => $url,
        ], 502);
    }

    if ($status < 200 || $status >= 300) {
        jsonResponse([
            'error' => 'HTTP request returned a non-success status.',
            'status' => $status,
            'url' => $url,
            'details' => mb_substr((string) $response, 0, 800),
        ], 502);
    }

    return (string) $response;
}
