CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS vacancies (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  grade TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  location TEXT,
  remote_format TEXT,
  employment_type TEXT,
  salary_min NUMERIC(12,2),
  salary_max NUMERIC(12,2),
  currency VARCHAR(8),
  requirements TEXT,
  responsibilities TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (public_id)
);

CREATE TABLE IF NOT EXISTS candidate_search_forms (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  vacancy_id BIGINT REFERENCES vacancies(id) ON DELETE SET NULL,
  vacancy_title TEXT NOT NULL,
  grade TEXT,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (public_id)
);

CREATE TABLE IF NOT EXISTS candidates (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  current_title TEXT,
  location TEXT,
  summary TEXT,
  experience_years NUMERIC(4,1),
  salary_expectation NUMERIC(12,2),
  currency VARCHAR(8),
  source TEXT,
  source_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (public_id)
);

CREATE TABLE IF NOT EXISTS contacts (
  id BIGSERIAL PRIMARY KEY,
  candidate_id BIGINT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  contact_type TEXT NOT NULL,
  contact_value TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resumes (
  id BIGSERIAL PRIMARY KEY,
  candidate_id BIGINT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  source TEXT,
  source_url TEXT,
  raw_text TEXT,
  structured_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  file_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS candidate_vacancies (
  id BIGSERIAL PRIMARY KEY,
  candidate_id BIGINT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  vacancy_id BIGINT NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'sourced',
  score NUMERIC(5,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (candidate_id, vacancy_id)
);

CREATE TABLE IF NOT EXISTS integration_profiles (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  model_name TEXT NOT NULL,
  api_key_encrypted TEXT NOT NULL,
  temperature NUMERIC(4,2) NOT NULL DEFAULT 0.2,
  max_results INTEGER NOT NULL DEFAULT 8,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (public_id)
);

CREATE TABLE IF NOT EXISTS agent_search_runs (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  search_form_id BIGINT REFERENCES candidate_search_forms(id) ON DELETE SET NULL,
  vacancy_id BIGINT REFERENCES vacancies(id) ON DELETE SET NULL,
  provider_name TEXT NOT NULL,
  model_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  query_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  results_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (public_id)
);

CREATE TABLE IF NOT EXISTS agent_candidate_leads (
  id BIGSERIAL PRIMARY KEY,
  public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  run_id BIGINT NOT NULL REFERENCES agent_search_runs(id) ON DELETE CASCADE,
  candidate_id BIGINT REFERENCES candidates(id) ON DELETE SET NULL,
  source TEXT NOT NULL,
  source_url TEXT NOT NULL,
  full_name TEXT,
  headline TEXT,
  location TEXT,
  summary TEXT,
  match_score NUMERIC(5,2),
  contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
  signals JSONB NOT NULL DEFAULT '[]'::jsonb,
  risks JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (run_id, source_url)
);

CREATE INDEX IF NOT EXISTS idx_search_forms_updated_at ON candidate_search_forms(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_candidates_source ON candidates(source);
CREATE INDEX IF NOT EXISTS idx_resumes_candidate_id ON resumes(candidate_id);
CREATE INDEX IF NOT EXISTS idx_contacts_candidate_id ON contacts(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_vacancies_vacancy_id ON candidate_vacancies(vacancy_id);
CREATE INDEX IF NOT EXISTS idx_integration_profiles_updated_at ON integration_profiles(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_search_runs_search_form_id ON agent_search_runs(search_form_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_candidate_leads_run_id ON agent_candidate_leads(run_id);
