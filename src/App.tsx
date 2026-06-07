import { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import './App.css'

type CandidateForm = {
  vacancyTitle: string
  grade: string
  department: string
  reportsTo: string
  directReports: string
  interactions: string
  teamScope: string
  openingReason: string
  searchGoal: string
  keywords: string[]
  excludedKeywords: string[]
  locations: string[]
  companies: string[]
  industries: string[]
  skills: string[]
  languages: string[]
  salaryMin: string
  salaryMax: string
  experienceFrom: string
  experienceTo: string
  remoteFormat: string
  employmentType: string
  englishLevel: string
  educationLevel: string
  domainExperience: string
  industryExperienceYears: string
  toolsAndSystems: string
  softSkills: string
  hardSkillsEvidence: string
  softSkillsEvidence: string
  mandatoryRequirements: string
  niceToHave: string
  responsibilities: string
  candidateSignals: string
  redFlags: string
  kpi: string
  kpiCalculation: string
  reporting: string
  bonusSystem: string
  socialPackage: string
  criticalityScore: string
  managerLevel: string
  accessScope: string
  sourceNotes: string
  outreachTone: string
  interviewStages: string
  probationTasks: string
  onboardingNotes: string
  careerPath: string
  comment: string
  sources: string[]
}

type SavedSearchForm = {
  publicId: string
  name: string
  vacancyTitle: string
  grade: string
  updatedAt: string
}

type AgentRuntimeConfig = {
  baseUrl: string
  model: string
  apiKey: string
  temperature: string
  maxResults: string
}

type AgentLead = {
  publicId: string
  candidateId: number
  source: string
  sourceUrl: string
  fullName: string
  headline: string
  location: string
  summary: string
  matchScore: number
  contacts: Array<{ type: string; value: string }>
  signals: string[]
  risks: string[]
  metadata: Record<string, unknown>
}

type AgentSearchRun = {
  publicId: string
  providerName: string
  modelName: string
  status: string
  resultsCount: number
  errorMessage: string | null
  createdAt: string
  updatedAt: string
  leads: AgentLead[]
}

type IntegrationProfile = {
  publicId: string
  name: string
  providerName: string
  baseUrl: string
  model: string
  apiKey: string
  temperature: string
  maxResults: string
  updatedAt: string
}

type ExportVacancy = {
  public_id: string
  title: string
  grade: string
  location: string
  remote_format: string
  employment_type: string
  salary_min: string
  salary_max: string
  requirements: string
  responsibilities: string
  updated_at: string
}

type ExportCandidate = {
  public_id: string
  full_name: string
  current_title: string
  location: string
  summary: string
  source: string
  source_url: string
  contacts: string
  latest_match_score: string
  created_at: string
}

type ExportLead = {
  run_public_id: string
  provider_name: string
  model_name: string
  run_created_at: string
  vacancy_title: string
  grade: string
  full_name: string
  headline: string
  location: string
  summary: string
  match_score: string
  source: string
  source_url: string
  signals: string
  risks: string
}

const sourceOptions = [
  'hh.ru',
  'LinkedIn',
  'Habr Career',
  'SuperJob',
  'Indeed',
  'Xing',
  'GitHub',
  'Behance',
  'Dribbble',
  'Telegram',
]

const gradeOptions = ['Intern', 'Junior', 'Middle', 'Senior', 'Lead', 'Head']
const remoteOptions = ['Не важно', 'Remote', 'Hybrid', 'Office']
const employmentOptions = ['Full-time', 'Part-time', 'Contract', 'Project', 'Consulting']
const englishOptions = ['Не требуется', 'A2', 'B1', 'B2', 'C1', 'Native']
const educationOptions = ['Не важно', 'Среднее специальное', 'Бакалавр', 'Магистр', 'PhD']

const presets = {
  department: ['Product', 'Engineering', 'Data', 'Marketing', 'Sales', 'Operations'],
  reportsTo: ['Head of Product', 'CPO', 'Product Lead', 'CEO', 'Head of Analytics', 'Engineering Manager'],
  directReports: [
    'Нет прямых подчиненных.',
    '1-2 аналитика.',
    'Небольшая продуктовая команда.',
    'Функциональное руководство без прямого подчинения.',
  ],
  interactions: [
    'Плотная работа с product manager, дизайнером и разработкой.',
    'Регулярное взаимодействие с маркетингом, продажами и саппортом.',
    'Кросс-функциональная работа с data/platform командой.',
  ],
  teamScope: [
    'Работа в продуктовой команде с PM, дизайнером и аналитиком.',
    'Роль в центральной функции аналитики с поддержкой нескольких команд.',
    'Индивидуальная экспертная роль с влиянием на продуктовую стратегию.',
  ],
  openingReason: [
    'Новая роль под запуск направления.',
    'Расширение команды из-за роста нагрузки.',
    'Замена сотрудника и сохранение зоны ответственности.',
  ],
  searchGoal: [
    'Найти кандидатов для холодного поиска и последующего сбора резюме по единому шаблону.',
    'Собрать короткий список релевантных кандидатов под активную вакансию.',
    'Подготовить pipeline кандидатов на ближайшие 2-3 месяца.',
  ],
  locations: ['Москва', 'Санкт-Петербург', 'Remote', 'Remote EU', 'Ереван', 'Белград'],
  companies: ['Яндекс', 'Avito', 'Т-Банк', 'Ozon', 'VK', 'Revolut'],
  industries: ['Fintech', 'E-commerce', 'SaaS', 'EdTech', 'HealthTech', 'Marketplace'],
  skills: ['SQL', 'Python', 'Tableau', 'Amplitude', 'Power BI', 'A/B testing', 'Product Metrics'],
  languages: ['Русский', 'English', 'Armenian', 'German'],
  domainExperience: [
    'Опыт в B2C цифровом продукте.',
    'Опыт в подписочной модели или retention-задачах.',
    'Опыт в high-load продукте с большим объемом событийных данных.',
  ],
  industryExperienceYears: ['1-3 года', '3-5 лет', '5-7 лет', '7+ лет'],
  toolsAndSystems: [
    'SQL, Python, Tableau, Amplitude.',
    'Excel/Google Sheets, ATS, LinkedIn Recruiter.',
    'dbt, ClickHouse, GA4, Mixpanel.',
  ],
  softSkills: [
    'Сильная коммуникация с бизнесом и продуктом.',
    'Самостоятельность и ownership.',
    'Структурное мышление и умение приоритизировать.',
  ],
  hardSkillsEvidence: [
    'Просить примеры реальных задач и решений по каждому ключевому навыку.',
    'Оценивать по кейсам, артефактам и глубине обсуждения инструментов.',
    'Проверять не знание терминов, а практический опыт применения.',
  ],
  softSkillsEvidence: [
    'Оценивать по конкретным рабочим кейсам и взаимодействию со стейкхолдерами.',
    'Смотреть на структуру мышления, ownership и качество аргументации.',
    'Проверять обратную связь, конфликтные кейсы и умение влиять без формальной власти.',
  ],
  mandatoryRequirements: [
    'Опыт продуктовой аналитики и уверенный SQL.',
    'Практика проведения или сопровождения A/B тестов.',
    'Умение формулировать выводы для бизнеса и продукта.',
  ],
  niceToHave: [
    'Опыт с Python или dbt.',
    'Опыт в high-load продукте.',
    'Работа в международной или распределенной команде.',
  ],
  responsibilities: [
    'Анализ продуктовых метрик и поиск точек роста.',
    'Сопровождение экспериментов и проверка гипотез.',
    'Подготовка выводов и рекомендаций для продуктовой команды.',
  ],
  candidateSignals: [
    'Рост ключевых метрик и измеримый impact.',
    'Ownership за направление или крупный кусок продукта.',
    'Сильная коммуникация с продуктом, бизнесом и разработкой.',
  ],
  redFlags: [
    'Нет конкретных результатов и измеримого impact.',
    'Роль описана слишком общо без персонального вклада.',
    'Слабая аргументация решений и отсутствие примеров взаимодействия.',
  ],
  kpi: [
    'Количество релевантных кандидатов в short list.',
    'Конверсия из sourcing в первый контакт.',
    'Скорость закрытия вакансии и качество найма.',
  ],
  kpiCalculation: [
    'Оцениваем кандидата по выполненным KPI и подтвержденным результатам.',
    'Считаем по влиянию на продуктовые метрики, а не только по зоне ответственности.',
    'Приоритет кандидатам с понятным принципом расчета результата и личным вкладом.',
  ],
  reporting: [
    'Еженедельный статус по воронке и качеству кандидатов.',
    'Отчетность по метрикам и гипотезам для product review.',
    'Регулярные обновления для hiring manager и HR.',
  ],
  bonusSystem: [
    'Годовой бонус по результатам performance review.',
    'Квартальная премия по KPI.',
    'Фикс без бонусной части.',
  ],
  socialPackage: [
    'ДМС после испытательного срока.',
    'Компенсация обучения и конференций.',
    'Гибкий график и техника от компании.',
  ],
  criticalityScore: ['1', '2', '3', '4', '5'],
  managerLevel: ['IC / без управления', 'Тимлид', 'Менеджер звена 1', 'Менеджер звена 2', 'Head / Director'],
  accessScope: [
    'Только продуктовые и аналитические системы.',
    'Доступ к ATS, отчетности и внутренним базам.',
    'Расширенный доступ к данным, BI и связанным сервисам.',
  ],
  sourceNotes: [
    'Приоритет профилям с проектным опытом и измеримым бизнес-эффектом.',
    'В LinkedIn важнее полнота профиля, в hh.ru - свежесть резюме.',
    'Telegram использовать для точечного поиска и отраслевых сообществ.',
  ],
  outreachTone: [
    'Точный, уважительный, без спама.',
    'Деловой и короткий, с акцентом на влияние роли.',
    'Персонализированный, с привязкой к конкретному опыту кандидата.',
  ],
  interviewStages: [
    'Скрининг HR -> интервью с hiring manager -> кейс -> финал.',
    'Скрининг -> техническое интервью -> интервью по культуре -> оффер.',
    'Первичный контакт -> кейсовое интервью -> финальное обсуждение.',
  ],
  probationTasks: [
    'Погружение в продукт и ключевые метрики за первый месяц.',
    'Подготовка первых аналитических выводов или карты поиска.',
    'Выход на самостоятельную работу с командой и процессами.',
  ],
  onboardingNotes: [
    'Онбординг по продукту, данным и внутренним процессам.',
    'Обучение по ATS, аналитическим системам и правилам коммуникации.',
    'Знакомство с ключевыми стейкхолдерами и командой.',
  ],
  careerPath: [
    'Рост в Lead / Head внутри функции.',
    'Углубление в экспертную IC-траекторию.',
    'Переход в смежные продуктовые или аналитические роли.',
  ],
  comment: [
    'Роль приоритетная, нужен быстрый short list.',
    'Не показывать кандидатов без доменного опыта.',
    'Сильный акцент на коммуникацию и зрелость в продуктовой среде.',
  ],
}

const initialForm: CandidateForm = {
  vacancyTitle: 'Senior Product Analyst',
  grade: 'Senior',
  department: 'Product',
  reportsTo: 'Head of Analytics',
  directReports: 'Нет прямых подчиненных.',
  interactions: 'Плотная работа с product manager, дизайнером и разработкой.',
  teamScope: 'Работа в продуктовой команде с PM, дизайнером и разработкой.',
  openingReason: 'Расширение команды из-за роста нагрузки.',
  searchGoal: 'Найти кандидатов для холодного поиска и последующего сбора резюме по единому шаблону.',
  keywords: ['product analytics', 'A/B testing', 'SQL', 'Python'],
  excludedKeywords: ['intern only', 'support'],
  locations: ['Москва', 'Санкт-Петербург', 'Remote EU'],
  companies: ['Яндекс', 'Avito', 'Т-Банк'],
  industries: ['E-commerce', 'Fintech'],
  skills: ['SQL', 'Tableau', 'Amplitude', 'Python', 'Product Metrics'],
  languages: ['Русский', 'English'],
  salaryMin: '250000',
  salaryMax: '400000',
  experienceFrom: '4',
  experienceTo: '8',
  remoteFormat: 'Hybrid',
  employmentType: 'Full-time',
  englishLevel: 'B2',
  educationLevel: 'Бакалавр',
  domainExperience: 'Опыт в B2C цифровом продукте и работе с retention/funnel задачами.',
  industryExperienceYears: '4',
  toolsAndSystems: 'SQL, Python, Tableau, продуктовая аналитика, событийные системы.',
  softSkills: 'Структурность, ownership, коммуникация с продуктом и бизнесом.',
  hardSkillsEvidence: 'По каждому ключевому навыку нужен пример реальной задачи, инструмента и результата.',
  softSkillsEvidence: 'Нужны кейсы про взаимодействие, влияние на решения и работу в конфликтных ситуациях.',
  mandatoryRequirements:
    'Опыт продуктовой аналитики, уверенный SQL, понимание экспериментов, работа с воронками и retention.',
  niceToHave:
    'Опыт в high-load продукте, работа с Python или dbt, плотное взаимодействие с продуктовой командой.',
  responsibilities:
    'Анализировать продуктовые метрики, строить гипотезы, сопровождать A/B тесты и формулировать выводы для команды.',
  candidateSignals:
    'Рост ключевых метрик, запуск аналитической системы, ownership, сильная продуктовая коммуникация.',
  redFlags:
    'Нет измеримого impact, общие формулировки, отсутствие личного вклада и слабая структура мышления.',
  kpi: 'Количество релевантных кандидатов, конверсия в отклик, скорость формирования short list.',
  kpiCalculation:
    'Оцениваем не только наличие KPI, но и личный вклад кандидата в достижение результата.',
  reporting: 'Еженедельный статус по поиску, качеству кандидатов и прогрессу по вакансии.',
  bonusSystem: 'Годовой бонус по результатам performance review.',
  socialPackage: 'ДМС, гибкий график, техника, компенсация обучения.',
  criticalityScore: '4',
  managerLevel: 'IC / без управления',
  accessScope: 'Продуктовые и аналитические системы, BI, рабочие инструменты команды.',
  sourceNotes: 'Приоритет профилям с проектным опытом и измеримым бизнес-эффектом.',
  outreachTone: 'Точный, уважительный, без спама. Подчеркивать продуктовую зону и влияние роли.',
  interviewStages: 'Скрининг HR -> интервью с hiring manager -> кейс -> финал.',
  probationTasks: 'За первый месяц погрузиться в продукт, команду и ключевые критерии поиска.',
  onboardingNotes: 'Онбординг по продукту, данным, внутренним процессам и стейкхолдерам.',
  careerPath: 'Рост в Lead или развитие в сильную экспертную IC-траекторию.',
  comment: 'Эта анкета будет базой для будущего агентского поиска и нормализации резюме.',
  sources: ['hh.ru', 'LinkedIn', 'Habr Career', 'Telegram'],
}

const agentRuntimeStorageKey = 'hr-vacuum-agent-runtime'
const initialAgentRuntime: AgentRuntimeConfig = {
  baseUrl: 'https://openrouter.ai/api/v1',
  model: 'nvidia/nemotron-3-super-120b-a12b:free',
  apiKey: '',
  temperature: '0.2',
  maxResults: '8',
}

function getApiBase() {
  const parts = window.location.pathname.split('/').filter(Boolean)
  const buildIndex = parts.indexOf('build')
  const rootParts = buildIndex >= 0 ? parts.slice(0, buildIndex) : parts
  const rootPath = rootParts.length ? `/${rootParts.join('/')}` : ''
  return `${window.location.origin}${rootPath}/api`
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function mergeForm(form: Partial<CandidateForm> | undefined): CandidateForm {
  return {
    ...initialForm,
    ...form,
    keywords: form?.keywords ?? initialForm.keywords,
    excludedKeywords: form?.excludedKeywords ?? initialForm.excludedKeywords,
    locations: form?.locations ?? initialForm.locations,
    companies: form?.companies ?? initialForm.companies,
    industries: form?.industries ?? initialForm.industries,
    skills: form?.skills ?? initialForm.skills,
    languages: form?.languages ?? initialForm.languages,
    sources: form?.sources ?? initialForm.sources,
  }
}

function loadAgentRuntime(): AgentRuntimeConfig {
  try {
    const raw = window.localStorage.getItem(agentRuntimeStorageKey)
    if (!raw) return initialAgentRuntime

    const parsed = JSON.parse(raw) as Partial<AgentRuntimeConfig>
    return {
      ...initialAgentRuntime,
      ...parsed,
      apiKey: '',
    }
  } catch {
    return initialAgentRuntime
  }
}

function appendPreset(current: string, preset: string) {
  const normalizedCurrent = current.trim()
  if (!normalizedCurrent) return preset
  if (normalizedCurrent.includes(preset)) return normalizedCurrent
  return `${normalizedCurrent}\n- ${preset}`
}

function FieldWithPresets({
  label,
  value,
  onChange,
  placeholder,
  options,
  multiline = false,
  rows = 3,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  options: string[]
  multiline?: boolean
  rows?: number
}) {
  const [selectedPreset, setSelectedPreset] = useState('')

  return (
    <div className="field field--full">
      <span>{label}</span>
      {multiline ? (
        <textarea rows={rows} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
      ) : (
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
      )}
      <div className="preset-row">
        <select value={selectedPreset} onChange={(event) => setSelectedPreset(event.target.value)}>
          <option value="">Выберите вариант</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="ghost-button ghost-button--small"
          onClick={() => {
            if (!selectedPreset) return
            onChange(multiline ? appendPreset(value, selectedPreset) : selectedPreset)
            setSelectedPreset('')
          }}
        >
          Подставить
        </button>
      </div>
    </div>
  )
}

function TagField({
  label,
  hint,
  items,
  onChange,
  placeholder,
  options,
}: {
  label: string
  hint?: string
  items: string[]
  onChange: (value: string[]) => void
  placeholder: string
  options: string[]
}) {
  const [draft, setDraft] = useState('')
  const [selectedOption, setSelectedOption] = useState('')

  const addTag = (value: string) => {
    const normalized = value.trim()
    if (!normalized || items.includes(normalized)) return
    onChange([...items, normalized])
    setDraft('')
    setSelectedOption('')
  }

  return (
    <div className="field field--full">
      <span>{label}</span>
      {hint ? <small>{hint}</small> : null}
      <div className="tag-field">
        <div className="tag-list">
          {items.map((item) => (
            <button
              type="button"
              key={item}
              className="tag"
              onClick={() => onChange(items.filter((entry) => entry !== item))}
            >
              {item}
              <strong>x</strong>
            </button>
          ))}
        </div>
        <div className="tag-controls">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault()
                addTag(draft)
              }
            }}
            placeholder={placeholder}
          />
          <button type="button" className="ghost-button ghost-button--small" onClick={() => addTag(draft)}>
            Добавить
          </button>
        </div>
        <div className="preset-row">
          <select value={selectedOption} onChange={(event) => setSelectedOption(event.target.value)}>
            <option value="">Выберите вариант</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button type="button" className="ghost-button ghost-button--small" onClick={() => addTag(selectedOption)}>
            Вставить
          </button>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [form, setForm] = useState<CandidateForm>(initialForm)
  const [savedForms, setSavedForms] = useState<SavedSearchForm[]>([])
  const [status, setStatus] = useState('Анкета еще не сохранена в базе.')
  const [isSaving, setIsSaving] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [currentFormId, setCurrentFormId] = useState<string | null>(null)
  const [agentRuntime, setAgentRuntime] = useState<AgentRuntimeConfig>(loadAgentRuntime)
  const [agentRuns, setAgentRuns] = useState<AgentSearchRun[]>([])
  const [agentStatus, setAgentStatus] = useState('Сначала сохрани анкету или сразу запусти поиск по текущей форме.')
  const [isAgentRunning, setIsAgentRunning] = useState(false)
  const [integrationProfiles, setIntegrationProfiles] = useState<IntegrationProfile[]>([])
  const [currentProfileId, setCurrentProfileId] = useState<string | null>(null)
  const [isProfileSaving, setIsProfileSaving] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const apiBase = getApiBase()

  useEffect(() => {
    const loadForms = async () => {
      try {
        const response = await fetch(`${apiBase}/search-forms.php?limit=6`)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = (await response.json()) as {
          items: SavedSearchForm[]
          latest?: { publicId: string; name: string; form: Partial<CandidateForm> }
        }

        setSavedForms(payload.items)

        if (payload.latest?.form) {
          setForm(mergeForm(payload.latest.form))
          setCurrentFormId(payload.latest.publicId)
          setStatus(`Загружен последний шаблон: ${payload.latest.name}.`)
        } else {
          setStatus('Подключение к базе активно. Можно сохранять анкету.')
        }
      } catch (error) {
        console.error(error)
        setStatus('Не удалось загрузить данные из базы. Проверь PHP API и подключение к PostgreSQL.')
      } finally {
        setIsLoading(false)
      }
    }

    void loadForms()
  }, [apiBase])

  useEffect(() => {
    const loadProfiles = async () => {
      try {
        const response = await fetch(`${apiBase}/integration-profiles.php`)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = (await response.json()) as { items: IntegrationProfile[] }
        setIntegrationProfiles(payload.items)

        if (payload.items[0]) {
          setCurrentProfileId(payload.items[0].publicId)
        }
      } catch (error) {
        console.error(error)
      }
    }

    void loadProfiles()
  }, [apiBase])

  useEffect(() => {
    window.localStorage.setItem(
      agentRuntimeStorageKey,
      JSON.stringify({
        baseUrl: agentRuntime.baseUrl,
        model: agentRuntime.model,
        temperature: agentRuntime.temperature,
        maxResults: agentRuntime.maxResults,
      }),
    )
  }, [agentRuntime])

  useEffect(() => {
    if (!currentFormId) {
      return
    }

    const loadAgentRuns = async () => {
      try {
        const response = await fetch(`${apiBase}/agent-search.php?formPublicId=${encodeURIComponent(currentFormId)}`)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = (await response.json()) as { items: AgentSearchRun[] }
        setAgentRuns(payload.items)
        if (payload.items[0]) {
          setAgentStatus(`Загружен последний агентский запуск: ${formatDate(payload.items[0].createdAt)}.`)
        }
      } catch (error) {
        console.error(error)
        setAgentStatus('Не удалось загрузить историю агентского поиска.')
      }
    }

    void loadAgentRuns()
  }, [apiBase, currentFormId])

  const filledScore = useMemo(() => {
    const entries = Object.values(form)
    const filled = entries.filter((value) => {
      if (Array.isArray(value)) return value.length > 0
      return value.trim().length > 0
    }).length

    return Math.round((filled / entries.length) * 100)
  }, [form])

  const searchQuery = useMemo(() => {
    return [form.vacancyTitle, form.department, ...form.keywords, ...form.skills, ...form.locations, form.grade]
      .filter(Boolean)
      .join(' | ')
  }, [form])

  const profileTemplate = useMemo(
    () => ({
      role: form.vacancyTitle,
      grade: form.grade,
      department: form.department,
      reportsTo: form.reportsTo,
      directReports: form.directReports,
      interactions: form.interactions,
      openingReason: form.openingReason,
      teamScope: form.teamScope,
      sources: form.sources,
      filters: {
        keywords: form.keywords,
        excludedKeywords: form.excludedKeywords,
        locations: form.locations,
        companies: form.companies,
        industries: form.industries,
        skills: form.skills,
        languages: form.languages,
      },
      conditions: {
        salaryRange: `${form.salaryMin || '0'}-${form.salaryMax || '0'}`,
        experience: `${form.experienceFrom || '0'}-${form.experienceTo || '0'} years`,
        remoteFormat: form.remoteFormat,
        employmentType: form.employmentType,
        englishLevel: form.englishLevel,
        educationLevel: form.educationLevel,
      },
      requirements: {
        mandatory: form.mandatoryRequirements,
        niceToHave: form.niceToHave,
        domainExperience: form.domainExperience,
        industryExperienceYears: form.industryExperienceYears,
        toolsAndSystems: form.toolsAndSystems,
        softSkills: form.softSkills,
        hardSkillsEvidence: form.hardSkillsEvidence,
        softSkillsEvidence: form.softSkillsEvidence,
        candidateSignals: form.candidateSignals,
        redFlags: form.redFlags,
      },
      process: {
        interviewStages: form.interviewStages,
        kpi: form.kpi,
        kpiCalculation: form.kpiCalculation,
        reporting: form.reporting,
        probationTasks: form.probationTasks,
        onboardingNotes: form.onboardingNotes,
        careerPath: form.careerPath,
      },
      assessment: {
        criticalityScore: form.criticalityScore,
        managerLevel: form.managerLevel,
        accessScope: form.accessScope,
      },
      compensation: {
        salaryRange: `${form.salaryMin || '0'}-${form.salaryMax || '0'}`,
        bonusSystem: form.bonusSystem,
        socialPackage: form.socialPackage,
      },
      output: {
        searchGoal: form.searchGoal,
        responsibilities: form.responsibilities,
        outreachTone: form.outreachTone,
        sourceNotes: form.sourceNotes,
        comment: form.comment,
      },
    }),
    [form],
  )

  const updateField = <K extends keyof CandidateForm>(key: K, value: CandidateForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const toggleSource = (source: string) => {
    const nextSources = form.sources.includes(source)
      ? form.sources.filter((item) => item !== source)
      : [...form.sources, source]
    updateField('sources', nextSources)
  }

  const saveForm = async () => {
    setIsSaving(true)
    setStatus('Сохраняю шаблон поиска в PostgreSQL...')

    try {
      const response = await fetch(`${apiBase}/search-form.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicId: currentFormId,
          name: `${form.vacancyTitle} / ${form.grade}`,
          form,
        }),
      })

      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const payload = (await response.json()) as { item: SavedSearchForm }
      setCurrentFormId(payload.item.publicId)
      setSavedForms((current) => {
        const next = [payload.item, ...current.filter((item) => item.publicId !== payload.item.publicId)]
        return next.slice(0, 6)
      })
      setStatus(`Шаблон сохранен в базе: ${payload.item.name}.`)
      return payload.item
    } catch (error) {
      console.error(error)
      setStatus('Сохранение не удалось. Проверь PHP API и подключение к PostgreSQL.')
      return null
    } finally {
      setIsSaving(false)
    }
  }

  const loadForm = async (publicId: string) => {
    setIsLoading(true)
    setStatus('Загружаю сохраненную анкету...')

    try {
      const response = await fetch(`${apiBase}/search-form.php?publicId=${encodeURIComponent(publicId)}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const payload = (await response.json()) as {
        item: { publicId: string; name: string; form: Partial<CandidateForm> }
      }

      setForm(mergeForm(payload.item.form))
      setCurrentFormId(payload.item.publicId)
      setStatus(`Загружен шаблон: ${payload.item.name}.`)
    } catch (error) {
      console.error(error)
      setStatus('Не удалось загрузить сохраненный шаблон.')
    } finally {
      setIsLoading(false)
    }
  }

  const saveIntegrationProfile = async () => {
    if (!agentRuntime.baseUrl.trim() || !agentRuntime.model.trim() || !agentRuntime.apiKey.trim()) {
      setAgentStatus('Для сохранения профиля заполни base URL, model и API key.')
      return
    }

    setIsProfileSaving(true)

    try {
      const response = await fetch(`${apiBase}/integration-profiles.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicId: currentProfileId,
          name: `${agentRuntime.model} / ${new URL(agentRuntime.baseUrl).host}`,
          providerName: new URL(agentRuntime.baseUrl).host,
          baseUrl: agentRuntime.baseUrl.trim(),
          model: agentRuntime.model.trim(),
          apiKey: agentRuntime.apiKey.trim(),
          temperature: Number(agentRuntime.temperature || '0.2'),
          maxResults: Number(agentRuntime.maxResults || '8'),
        }),
      })

      const payload = (await response.json()) as { item?: IntegrationProfile; error?: string }
      if (!response.ok || !payload.item) {
        throw new Error(payload.error ?? `HTTP ${response.status}`)
      }

      setCurrentProfileId(payload.item.publicId)
      setIntegrationProfiles((current) => {
        const next = [payload.item!, ...current.filter((item) => item.publicId !== payload.item!.publicId)]
        return next
      })
      setAgentStatus(`Профиль интеграции сохранен: ${payload.item.name}.`)
    } catch (error) {
      console.error(error)
      setAgentStatus(`Не удалось сохранить профиль интеграции: ${error instanceof Error ? error.message : 'unknown error'}.`)
    } finally {
      setIsProfileSaving(false)
    }
  }

  const applyIntegrationProfile = (profileId: string) => {
    const profile = integrationProfiles.find((item) => item.publicId === profileId)
    if (!profile) return

    setCurrentProfileId(profile.publicId)
    setAgentRuntime({
      baseUrl: profile.baseUrl,
      model: profile.model,
      apiKey: profile.apiKey,
      temperature: profile.temperature,
      maxResults: profile.maxResults,
    })
    setAgentStatus(`Загружен API-профиль: ${profile.name}.`)
  }

  const deleteIntegrationProfile = async () => {
    if (!currentProfileId) return

    try {
      const response = await fetch(`${apiBase}/integration-profiles.php?publicId=${encodeURIComponent(currentProfileId)}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      setIntegrationProfiles((current) => current.filter((item) => item.publicId !== currentProfileId))
      setCurrentProfileId(null)
      setAgentStatus('Профиль интеграции удален.')
    } catch (error) {
      console.error(error)
      setAgentStatus(`Не удалось удалить профиль интеграции: ${error instanceof Error ? error.message : 'unknown error'}.`)
    }
  }

  const exportExcel = async () => {
    setIsExporting(true)

    try {
      const response = await fetch(`${apiBase}/export-data.php`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const payload = (await response.json()) as {
        vacancies: ExportVacancy[]
        candidates: ExportCandidate[]
        leads: ExportLead[]
      }

      const workbook = XLSX.utils.book_new()
      const vacanciesSheet = XLSX.utils.json_to_sheet(
        payload.vacancies.map((item) => ({
          publicId: item.public_id,
          title: item.title,
          grade: item.grade,
          location: item.location,
          remoteFormat: item.remote_format,
          employmentType: item.employment_type,
          salaryMin: item.salary_min,
          salaryMax: item.salary_max,
          requirements: item.requirements,
          responsibilities: item.responsibilities,
          updatedAt: formatDate(item.updated_at),
        })),
      )
      const candidatesSheet = XLSX.utils.json_to_sheet(
        payload.candidates.map((item) => ({
          publicId: item.public_id,
          fullName: item.full_name,
          currentTitle: item.current_title,
          location: item.location,
          summary: item.summary,
          source: item.source,
          sourceUrl: item.source_url,
          contacts: item.contacts,
          latestMatchScore: item.latest_match_score,
          createdAt: formatDate(item.created_at),
        })),
      )
      const leadsSheet = XLSX.utils.json_to_sheet(
        payload.leads.map((item) => ({
          runId: item.run_public_id,
          vacancyTitle: item.vacancy_title,
          grade: item.grade,
          provider: item.provider_name,
          model: item.model_name,
          runCreatedAt: formatDate(item.run_created_at),
          fullName: item.full_name,
          headline: item.headline,
          location: item.location,
          summary: item.summary,
          matchScore: item.match_score,
          source: item.source,
          sourceUrl: item.source_url,
          signals: item.signals,
          risks: item.risks,
        })),
      )

      XLSX.utils.book_append_sheet(workbook, vacanciesSheet, 'Vacancies')
      XLSX.utils.book_append_sheet(workbook, candidatesSheet, 'Candidates')
      XLSX.utils.book_append_sheet(workbook, leadsSheet, 'AgentLeads')

      XLSX.writeFile(workbook, `hr-vacuum-export-${new Date().toISOString().slice(0, 10)}.xlsx`)
      setAgentStatus('Excel выгрузка готова.')
    } catch (error) {
      console.error(error)
      setAgentStatus(`Не удалось собрать Excel: ${error instanceof Error ? error.message : 'unknown error'}.`)
    } finally {
      setIsExporting(false)
    }
  }

  const runAgentSearch = async () => {
    if (!agentRuntime.baseUrl.trim() || !agentRuntime.model.trim() || !agentRuntime.apiKey.trim()) {
      setAgentStatus('Заполни base URL, model и API key для модели.')
      return
    }

    let formId = currentFormId
    if (!formId) {
      const saved = await saveForm()
      if (!saved) return
      formId = saved.publicId
    }

    setIsAgentRunning(true)
    setAgentStatus('Агент собирает публичные результаты и передает их модели на ранжирование...')

    try {
      const response = await fetch(`${apiBase}/agent-search.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formPublicId: formId,
          form,
          runtime: {
            baseUrl: agentRuntime.baseUrl.trim(),
            model: agentRuntime.model.trim(),
            apiKey: agentRuntime.apiKey.trim(),
            temperature: Number(agentRuntime.temperature || '0.2'),
            maxResults: Number(agentRuntime.maxResults || '8'),
          },
        }),
      })

      const payload = (await response.json()) as {
        error?: string
        run?: AgentSearchRun
      }
      if (!response.ok || !payload.run) {
        throw new Error(payload.error ?? `HTTP ${response.status}`)
      }

      setAgentRuns((current) => [payload.run!, ...current.filter((item) => item.publicId !== payload.run!.publicId)])
      setAgentStatus(`Агентский поиск завершен. Найдено карточек: ${payload.run.resultsCount}.`)
    } catch (error) {
      console.error(error)
      setAgentStatus(`Агентский поиск завершился ошибкой: ${error instanceof Error ? error.message : 'unknown error'}.`)
    } finally {
      setIsAgentRunning(false)
    }
  }

  return (
    <div className="app-shell">
      <section className="hero-panel">
        <div className="hero-panel__copy">
          <p className="eyebrow">HR Search Intake</p>
          <h1>Анкета поиска кандидатов и резюме</h1>
          <p className="hero-text">
            Из шаблона паспорта должности в форму добавлены поля, которые помогают не только искать,
            но и объективно оценивать кандидата: стаж в отрасли, подтверждение hard/soft skills,
            KPI с принципом расчета, критичность роли, уровень менеджера и круг доступов.
          </p>
        </div>

        <div className="hero-panel__stats">
          <div className="stat-card">
            <span>Заполненность анкеты</span>
            <strong>{filledScore}%</strong>
          </div>
          <div className="stat-card">
            <span>Активные источники</span>
            <strong>{form.sources.length}</strong>
          </div>
          <div className="stat-card">
            <span>Поисковый запрос</span>
            <code>{searchQuery || 'Заполните поля'}</code>
          </div>
        </div>
      </section>

      <main className="workspace">
        <form className="form-panel">
          <section className="panel-section">
            <div className="section-heading">
              <h2>Сохранение в базу</h2>
              <p>{status}</p>
            </div>
            <div className="toolbar">
              <button type="button" className="action-button" onClick={() => void saveForm()} disabled={isSaving}>
                {isSaving ? 'Сохранение...' : 'Сохранить шаблон'}
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  setForm(initialForm)
                  setCurrentFormId(null)
                  setAgentRuns([])
                  setStatus('Форма сброшена к исходному шаблону.')
                }}
              >
                Сбросить форму
              </button>
            </div>

            <div className="saved-list">
              <div className="saved-list__heading">
                <strong>Последние сохраненные анкеты</strong>
                <span>{isLoading ? 'Загрузка...' : `${savedForms.length} шт.`}</span>
              </div>
              {savedForms.length === 0 ? (
                <p className="saved-list__empty">Пока в базе нет сохраненных анкет.</p>
              ) : (
                savedForms.map((item) => (
                  <button
                    type="button"
                    key={item.publicId}
                    className="saved-item"
                    onClick={() => void loadForm(item.publicId)}
                  >
                    <strong>{item.name}</strong>
                    <span>
                      {item.vacancyTitle} · {item.grade} · {formatDate(item.updatedAt)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Агентский поиск</h2>
              <p>{agentStatus}</p>
            </div>
            <div className="toolbar">
              <select
                className="profile-select"
                value={currentProfileId ?? ''}
                onChange={(event) => {
                  const value = event.target.value
                  setCurrentProfileId(value || null)
                  if (value) applyIntegrationProfile(value)
                }}
              >
                <option value="">Новый API-профиль</option>
                {integrationProfiles.map((profile) => (
                  <option key={profile.publicId} value={profile.publicId}>
                    {profile.name}
                  </option>
                ))}
              </select>
              <button type="button" className="ghost-button" onClick={() => void saveIntegrationProfile()} disabled={isProfileSaving}>
                {isProfileSaving ? 'Сохранение профиля...' : 'Сохранить API-профиль'}
              </button>
              <button type="button" className="ghost-button" onClick={() => void deleteIntegrationProfile()} disabled={!currentProfileId}>
                Удалить профиль
              </button>
              <button type="button" className="ghost-button" onClick={() => void exportExcel()} disabled={isExporting}>
                {isExporting ? 'Сборка Excel...' : 'Экспорт в Excel'}
              </button>
            </div>
            <div className="field-grid">
              <label className="field field--full">
                <span>OpenAI-compatible base URL</span>
                <input
                  value={agentRuntime.baseUrl}
                  onChange={(event) => setAgentRuntime((current) => ({ ...current, baseUrl: event.target.value }))}
                  placeholder="https://api.openai.com/v1"
                />
                <small>API key используется только во время запуска и не сохраняется в localStorage или базе.</small>
              </label>
              <label className="field">
                <span>Model</span>
                <input
                  value={agentRuntime.model}
                  onChange={(event) => setAgentRuntime((current) => ({ ...current, model: event.target.value }))}
                  placeholder="gpt-4.1-mini или другая совместимая модель"
                />
              </label>
              <label className="field">
                <span>API key</span>
                <input
                  type="password"
                  value={agentRuntime.apiKey}
                  onChange={(event) => setAgentRuntime((current) => ({ ...current, apiKey: event.target.value }))}
                  placeholder="sk-..."
                />
              </label>
              <label className="field">
                <span>Temperature</span>
                <input
                  value={agentRuntime.temperature}
                  onChange={(event) => setAgentRuntime((current) => ({ ...current, temperature: event.target.value }))}
                  placeholder="0.2"
                />
              </label>
              <label className="field">
                <span>Макс. карточек</span>
                <input
                  value={agentRuntime.maxResults}
                  onChange={(event) => setAgentRuntime((current) => ({ ...current, maxResults: event.target.value }))}
                  placeholder="8"
                />
              </label>
            </div>
            <div className="toolbar">
              <button type="button" className="action-button" onClick={() => void runAgentSearch()} disabled={isAgentRunning}>
                {isAgentRunning ? 'Поиск...' : 'Запустить агентский поиск'}
              </button>
            </div>

            <div className="agent-run-list">
              {agentRuns.length === 0 ? (
                <p className="saved-list__empty">Пока нет запусков по этой анкете.</p>
              ) : (
                agentRuns.map((run) => (
                  <article key={run.publicId} className="agent-run-card">
                    <div className="agent-run-card__header">
                      <div>
                        <strong>
                          {run.providerName} / {run.modelName}
                        </strong>
                        <span>
                          {formatDate(run.createdAt)} · {run.resultsCount} карточек
                        </span>
                      </div>
                      <span className="run-status">{run.status}</span>
                    </div>
                    {run.errorMessage ? <p className="saved-list__empty">{run.errorMessage}</p> : null}
                    <div className="agent-lead-list">
                      {run.leads.map((lead) => (
                        <article key={lead.publicId} className="agent-lead-card">
                          <div className="agent-lead-card__header">
                            <div>
                              <h3>{lead.fullName || 'Без имени'}</h3>
                              <p>
                                {lead.headline || 'Без headline'} · {lead.source}
                              </p>
                            </div>
                            <strong>{Math.round(lead.matchScore)}</strong>
                          </div>
                          <p>{lead.summary}</p>
                          <div className="agent-meta">
                            <span>{lead.location || 'Локация не определена'}</span>
                            <a href={lead.sourceUrl} target="_blank" rel="noreferrer">
                              Открыть источник
                            </a>
                          </div>
                          {lead.contacts.length > 0 ? (
                            <div className="agent-list-block">
                              <span>Контакты</span>
                              <div className="tag-list">
                                {lead.contacts.map((contact) => (
                                  <span key={`${contact.type}-${contact.value}`} className="tag tag--static">
                                    {contact.type}: {contact.value}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {lead.signals.length > 0 ? (
                            <div className="agent-list-block">
                              <span>Сигналы совпадения</span>
                              <ul className="agent-bullet-list">
                                {lead.signals.map((signal) => (
                                  <li key={signal}>{signal}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {lead.risks.length > 0 ? (
                            <div className="agent-list-block">
                              <span>Риски</span>
                              <ul className="agent-bullet-list">
                                {lead.risks.map((risk) => (
                                  <li key={risk}>{risk}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Паспорт роли</h2>
              <p>Блоки роли, команды и организационного контекста вакансии.</p>
            </div>
            <div className="field-grid">
              <label className="field">
                <span>Название вакансии</span>
                <input value={form.vacancyTitle} onChange={(event) => updateField('vacancyTitle', event.target.value)} />
              </label>
              <label className="field">
                <span>Грейд</span>
                <select value={form.grade} onChange={(event) => updateField('grade', event.target.value)}>
                  {gradeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <FieldWithPresets
                label="Функция / департамент"
                value={form.department}
                onChange={(value) => updateField('department', value)}
                placeholder="Product, Data, Engineering"
                options={presets.department}
              />
              <FieldWithPresets
                label="Кому подчиняется"
                value={form.reportsTo}
                onChange={(value) => updateField('reportsTo', value)}
                placeholder="Head of Product"
                options={presets.reportsTo}
              />
              <FieldWithPresets
                label="Прямые подчиненные"
                value={form.directReports}
                onChange={(value) => updateField('directReports', value)}
                placeholder="Есть ли прямые подчиненные"
                options={presets.directReports}
                multiline
              />
              <FieldWithPresets
                label="Взаимодействия по должности"
                value={form.interactions}
                onChange={(value) => updateField('interactions', value)}
                placeholder="С кем и как взаимодействует роль"
                options={presets.interactions}
                multiline
              />
              <FieldWithPresets
                label="Контекст команды"
                value={form.teamScope}
                onChange={(value) => updateField('teamScope', value)}
                placeholder="Как устроена команда и зона роли"
                options={presets.teamScope}
                multiline
              />
              <FieldWithPresets
                label="Причина открытия вакансии"
                value={form.openingReason}
                onChange={(value) => updateField('openingReason', value)}
                placeholder="Новая роль, замена, рост команды"
                options={presets.openingReason}
                multiline
              />
              <FieldWithPresets
                label="Цель поиска"
                value={form.searchGoal}
                onChange={(value) => updateField('searchGoal', value)}
                placeholder="Кого ищем и зачем"
                options={presets.searchGoal}
                multiline
              />
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Источники поиска</h2>
              <p>Где агент будет искать кандидатов и как трактовать эти источники.</p>
            </div>
            <div className="source-grid">
              {sourceOptions.map((source) => (
                <button
                  type="button"
                  key={source}
                  className={form.sources.includes(source) ? 'source-pill source-pill--active' : 'source-pill'}
                  onClick={() => toggleSource(source)}
                >
                  {source}
                </button>
              ))}
            </div>

            <FieldWithPresets
              label="Примечания по источникам"
              value={form.sourceNotes}
              onChange={(value) => updateField('sourceNotes', value)}
              placeholder="Что важно учитывать по каждому каналу"
              options={presets.sourceNotes}
              multiline
            />
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Фильтры и ключи</h2>
              <p>Теги с явным добавлением и выпадающими вариантами, без авто-добавления и удаления по blur.</p>
            </div>
            <div className="field-grid">
              <TagField
                label="Ключевые слова"
                hint="Тег добавляется только по Enter, кнопке или quick pick."
                items={form.keywords}
                onChange={(value) => updateField('keywords', value)}
                placeholder="SQL, CRM, B2B SaaS"
                options={presets.skills}
              />
              <TagField
                label="Исключающие слова"
                items={form.excludedKeywords}
                onChange={(value) => updateField('excludedKeywords', value)}
                placeholder="support, trainee only"
                options={['intern only', 'support', 'junior only', 'outsourcing', 'freelance only']}
              />
              <TagField
                label="Локации"
                items={form.locations}
                onChange={(value) => updateField('locations', value)}
                placeholder="Москва, Берлин, Remote"
                options={presets.locations}
              />
              <TagField
                label="Компании-доноры"
                items={form.companies}
                onChange={(value) => updateField('companies', value)}
                placeholder="Яндекс, Ozon, Revolut"
                options={presets.companies}
              />
              <TagField
                label="Индустрии"
                items={form.industries}
                onChange={(value) => updateField('industries', value)}
                placeholder="Fintech, EdTech"
                options={presets.industries}
              />
              <TagField
                label="Навыки"
                items={form.skills}
                onChange={(value) => updateField('skills', value)}
                placeholder="Python, Power BI, ML"
                options={presets.skills}
              />
              <TagField
                label="Языки"
                items={form.languages}
                onChange={(value) => updateField('languages', value)}
                placeholder="Русский, English"
                options={presets.languages}
              />
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Условия и ограничения</h2>
              <p>Без валюты, только диапазон, опыт и формальные ограничения.</p>
            </div>
            <div className="field-grid">
              <label className="field">
                <span>Зарплата от</span>
                <input value={form.salaryMin} onChange={(event) => updateField('salaryMin', event.target.value)} placeholder="250000" />
              </label>
              <label className="field">
                <span>Зарплата до</span>
                <input value={form.salaryMax} onChange={(event) => updateField('salaryMax', event.target.value)} placeholder="400000" />
              </label>
              <label className="field">
                <span>Опыт от, лет</span>
                <input value={form.experienceFrom} onChange={(event) => updateField('experienceFrom', event.target.value)} placeholder="3" />
              </label>
              <label className="field">
                <span>Опыт до, лет</span>
                <input value={form.experienceTo} onChange={(event) => updateField('experienceTo', event.target.value)} placeholder="8" />
              </label>
              <label className="field">
                <span>Формат работы</span>
                <select value={form.remoteFormat} onChange={(event) => updateField('remoteFormat', event.target.value)}>
                  {remoteOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Тип занятости</span>
                <select value={form.employmentType} onChange={(event) => updateField('employmentType', event.target.value)}>
                  {employmentOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>English level</span>
                <select value={form.englishLevel} onChange={(event) => updateField('englishLevel', event.target.value)}>
                  {englishOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Образование</span>
                <select value={form.educationLevel} onChange={(event) => updateField('educationLevel', event.target.value)}>
                  {educationOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Требования и профиль</h2>
              <p>Must-have, nice-to-have, доменный опыт, инструменты и признаки сильного кандидата.</p>
            </div>
            <div className="field-grid">
              <FieldWithPresets
                label="Обязательные требования"
                value={form.mandatoryRequirements}
                onChange={(value) => updateField('mandatoryRequirements', value)}
                placeholder="Что обязательно должно быть у кандидата"
                options={presets.mandatoryRequirements}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Желательно иметь"
                value={form.niceToHave}
                onChange={(value) => updateField('niceToHave', value)}
                placeholder="Дополнительные преимущества"
                options={presets.niceToHave}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Доменный опыт"
                value={form.domainExperience}
                onChange={(value) => updateField('domainExperience', value)}
                placeholder="Какой опыт в домене важен"
                options={presets.domainExperience}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Стаж в отрасли"
                value={form.industryExperienceYears}
                onChange={(value) => updateField('industryExperienceYears', value)}
                placeholder="Сколько лет опыта в нужной отрасли"
                options={presets.industryExperienceYears}
              />
              <FieldWithPresets
                label="Инструменты и системы"
                value={form.toolsAndSystems}
                onChange={(value) => updateField('toolsAndSystems', value)}
                placeholder="Стек и системы, которые важны"
                options={presets.toolsAndSystems}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Soft skills"
                value={form.softSkills}
                onChange={(value) => updateField('softSkills', value)}
                placeholder="Какие мягкие навыки важны"
                options={presets.softSkills}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Зоны ответственности"
                value={form.responsibilities}
                onChange={(value) => updateField('responsibilities', value)}
                placeholder="Какие задачи будет решать человек"
                options={presets.responsibilities}
                multiline
                rows={4}
              />
              <FieldWithPresets
                label="Сигналы сильного кандидата"
                value={form.candidateSignals}
                onChange={(value) => updateField('candidateSignals', value)}
                placeholder="Что особенно важно увидеть в профиле"
                options={presets.candidateSignals}
                multiline
                rows={4}
              />
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>KPI и процесс</h2>
              <p>Что считается успехом по роли и как будет идти найм.</p>
            </div>
            <div className="field-grid">
              <FieldWithPresets
                label="KPI / критерии успеха"
                value={form.kpi}
                onChange={(value) => updateField('kpi', value)}
                placeholder="Как измеряется успех по роли"
                options={presets.kpi}
                multiline
              />
              <FieldWithPresets
                label="Показатели и принцип расчета"
                value={form.kpiCalculation}
                onChange={(value) => updateField('kpiCalculation', value)}
                placeholder="Как именно считать результат по роли"
                options={presets.kpiCalculation}
                multiline
              />
              <FieldWithPresets
                label="Отчетность"
                value={form.reporting}
                onChange={(value) => updateField('reporting', value)}
                placeholder="Какая отчетность ожидается"
                options={presets.reporting}
                multiline
              />
              <FieldWithPresets
                label="Этапы интервью"
                value={form.interviewStages}
                onChange={(value) => updateField('interviewStages', value)}
                placeholder="Скрининг -> интервью -> кейс -> финал"
                options={presets.interviewStages}
                multiline
              />
              <FieldWithPresets
                label="Система премирования"
                value={form.bonusSystem}
                onChange={(value) => updateField('bonusSystem', value)}
                placeholder="Как устроен бонус"
                options={presets.bonusSystem}
                multiline
              />
              <FieldWithPresets
                label="Соцпакет"
                value={form.socialPackage}
                onChange={(value) => updateField('socialPackage', value)}
                placeholder="Льготы и бенефиты"
                options={presets.socialPackage}
                multiline
              />
              <FieldWithPresets
                label="Тон первого контакта"
                value={form.outreachTone}
                onChange={(value) => updateField('outreachTone', value)}
                placeholder="Как писать первое сообщение"
                options={presets.outreachTone}
                multiline
              />
              <FieldWithPresets
                label="Испытательный срок и задачи"
                value={form.probationTasks}
                onChange={(value) => updateField('probationTasks', value)}
                placeholder="Что должно случиться на испытательном сроке"
                options={presets.probationTasks}
                multiline
              />
              <FieldWithPresets
                label="Онбординг и обучение"
                value={form.onboardingNotes}
                onChange={(value) => updateField('onboardingNotes', value)}
                placeholder="Какие темы нужны для входа в роль"
                options={presets.onboardingNotes}
                multiline
              />
              <FieldWithPresets
                label="Карьерная траектория"
                value={form.careerPath}
                onChange={(value) => updateField('careerPath', value)}
                placeholder="Какие есть варианты роста"
                options={presets.careerPath}
                multiline
              />
              <FieldWithPresets
                label="Комментарий"
                value={form.comment}
                onChange={(value) => updateField('comment', value)}
                placeholder="Любые рабочие пометки"
                options={presets.comment}
                multiline
              />
            </div>
          </section>

          <section className="panel-section">
            <div className="section-heading">
              <h2>Объективная оценка кандидата</h2>
              <p>Поля из паспорта должности, которые помогают формализовать оценку и ранжирование.</p>
            </div>
            <div className="field-grid">
              <FieldWithPresets
                label="Подтверждение hard skills"
                value={form.hardSkillsEvidence}
                onChange={(value) => updateField('hardSkillsEvidence', value)}
                placeholder="По каким фактам проверяем hard skills"
                options={presets.hardSkillsEvidence}
                multiline
              />
              <FieldWithPresets
                label="Подтверждение soft skills"
                value={form.softSkillsEvidence}
                onChange={(value) => updateField('softSkillsEvidence', value)}
                placeholder="По каким кейсам проверяем soft skills"
                options={presets.softSkillsEvidence}
                multiline
              />
              <FieldWithPresets
                label="Критичность роли"
                value={form.criticalityScore}
                onChange={(value) => updateField('criticalityScore', value)}
                placeholder="1-5"
                options={presets.criticalityScore}
              />
              <FieldWithPresets
                label="Номер звена менеджера"
                value={form.managerLevel}
                onChange={(value) => updateField('managerLevel', value)}
                placeholder="IC, Lead, Head"
                options={presets.managerLevel}
              />
              <FieldWithPresets
                label="Круг доступов"
                value={form.accessScope}
                onChange={(value) => updateField('accessScope', value)}
                placeholder="Какие системы и доступы предполагает роль"
                options={presets.accessScope}
                multiline
              />
              <FieldWithPresets
                label="Красные флаги"
                value={form.redFlags}
                onChange={(value) => updateField('redFlags', value)}
                placeholder="Какие признаки снижают оценку кандидата"
                options={presets.redFlags}
                multiline
              />
            </div>
          </section>
        </form>

        <aside className="preview-panel">
          <section className="preview-card">
            <div className="section-heading">
              <h2>Сводка шаблона</h2>
              <p>Быстрый срез роли, команды и поисковых ограничений.</p>
            </div>
            <div className="preview-list">
              <div>
                <span>Роль</span>
                <strong>{form.vacancyTitle}</strong>
              </div>
              <div>
                <span>Департамент</span>
                <strong>{form.department}</strong>
              </div>
              <div>
                <span>Кому подчиняется</span>
                <strong>{form.reportsTo}</strong>
              </div>
              <div>
                <span>Критичность</span>
                <strong>{form.criticalityScore}</strong>
              </div>
              <div>
                <span>Источники</span>
                <strong>{form.sources.join(', ') || 'Не выбраны'}</strong>
              </div>
              <div>
                <span>Ключевые слова</span>
                <strong>{form.keywords.join(', ') || 'Нет'}</strong>
              </div>
            </div>
          </section>

          <section className="preview-card">
            <div className="section-heading">
              <h2>JSON для агента</h2>
              <p>Анкета уже готова для передачи в поиск, парсинг, оценку и нормализацию профилей.</p>
            </div>
            <pre>{JSON.stringify(profileTemplate, null, 2)}</pre>
          </section>
        </aside>
      </main>
    </div>
  )
}

export default App
