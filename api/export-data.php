<?php

declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

requireMethod('GET');

$pdo = database();

$vacancies = $pdo->query(
    'SELECT
        v.public_id,
        v.title,
        COALESCE(v.grade, \'\') AS grade,
        COALESCE(v.location, \'\') AS location,
        COALESCE(v.remote_format, \'\') AS remote_format,
        COALESCE(v.employment_type, \'\') AS employment_type,
        COALESCE(v.salary_min::text, \'\') AS salary_min,
        COALESCE(v.salary_max::text, \'\') AS salary_max,
        COALESCE(v.requirements, \'\') AS requirements,
        COALESCE(v.responsibilities, \'\') AS responsibilities,
        v.updated_at
     FROM vacancies v
     ORDER BY v.updated_at DESC'
)->fetchAll();

$candidates = $pdo->query(
    'SELECT
        c.public_id,
        c.full_name,
        COALESCE(c.current_title, \'\') AS current_title,
        COALESCE(c.location, \'\') AS location,
        COALESCE(c.summary, \'\') AS summary,
        COALESCE(c.source, \'\') AS source,
        COALESCE(c.source_url, \'\') AS source_url,
        c.created_at,
        COALESCE(
            (
                SELECT string_agg(contact_type || \': \' || contact_value, \' | \')
                FROM contacts
                WHERE candidate_id = c.id
            ),
            \'\'
        ) AS contacts,
        COALESCE(
            (
                SELECT lead.match_score::text
                FROM agent_candidate_leads lead
                WHERE lead.candidate_id = c.id
                ORDER BY lead.created_at DESC
                LIMIT 1
            ),
            \'\'
        ) AS latest_match_score
     FROM candidates c
     ORDER BY c.created_at DESC'
)->fetchAll();

$leads = $pdo->query(
    'SELECT
        runs.public_id AS run_public_id,
        runs.provider_name,
        runs.model_name,
        runs.created_at AS run_created_at,
        COALESCE(forms.vacancy_title, \'\') AS vacancy_title,
        COALESCE(forms.grade, \'\') AS grade,
        COALESCE(leads.full_name, \'\') AS full_name,
        COALESCE(leads.headline, \'\') AS headline,
        COALESCE(leads.location, \'\') AS location,
        COALESCE(leads.summary, \'\') AS summary,
        COALESCE(leads.match_score::text, \'\') AS match_score,
        COALESCE(leads.source, \'\') AS source,
        COALESCE(leads.source_url, \'\') AS source_url,
        COALESCE(
            (
                SELECT string_agg(value, \' | \')
                FROM jsonb_array_elements_text(leads.signals) AS value
            ),
            \'\'
        ) AS signals,
        COALESCE(
            (
                SELECT string_agg(value, \' | \')
                FROM jsonb_array_elements_text(leads.risks) AS value
            ),
            \'\'
        ) AS risks
     FROM agent_candidate_leads leads
     INNER JOIN agent_search_runs runs ON runs.id = leads.run_id
     LEFT JOIN candidate_search_forms forms ON forms.id = runs.search_form_id
     ORDER BY runs.created_at DESC, leads.match_score DESC NULLS LAST'
)->fetchAll();

jsonResponse([
    'vacancies' => $vacancies,
    'candidates' => $candidates,
    'leads' => $leads,
]);
