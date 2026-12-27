export type UserRole = 'group_manager' | 'branch_manager' | 'analyst' | 'super_admin'

export interface User {
  id: number
  email: string
  full_name: string
  title: string
  role: UserRole
  region_id: number | null
  region_name: string | null
  branch_id: number | null
  branch_name: string | null
}

export interface AnalyticsRules {
  id?: number
  anomaly_delta_pp: number
  chronic_threshold_pct: number
  consistency_min_months: number
  single_channel_gap_pp: number
  min_reviews_for_trend: number
  updated_at?: string | null
  updated_by?: string
}

export interface CategorySummary {
  category: string
  label: string
  short: string
  description: string
  total_neg: number
  region_avg_pct: number
  anomaly_count: number
  anomaly_branches: string[]
  is_chronic_region: boolean
  top_branch_name: string
  top_branch_rate: number
}

export interface MapBranchPoint {
  branch_id: number
  code: string
  name: string
  short_name: string
  district: string
  address: string
  branch_type: string
  lat: number
  lng: number
  total_reviews: number
  avg_rating: number
  issue_neg_count: number
  issue_rate_pct: number
  region_avg_pct: number
  delta_pp: number
  status: 'anomaly' | 'chronic_region' | 'normal'
  kelley_label: string
  orders_per_staff: number
  staff_count: number
  daily_orders: number
  avg_prep_minutes: number
  open_cases: number
}

export interface Stacked100Row {
  branch_id: number
  short_name: string
  total_reviews: number
  selected_count: number
  selected_pct: number
  other_neg_count: number
  other_neg_pct: number
  clean_count: number
  clean_pct: number
  status: 'anomaly' | 'chronic_region' | 'normal'
  delta_pp: number
}

export interface TimePoint {
  month: string
  label: string
  total: number
  neg_count: number
  low_sample?: boolean
  ci_low?: number | null
  ci_high?: number | null
  rate_pct: number | null
}

export interface PlatformSeries {
  key: string
  label: string
  points: TimePoint[]
}

export interface TableBranchRow {
  branch_id: number
  short_name: string
  name: string
  branch_type: string
  total_reviews: number
  avg_rating: number
  issue_neg_count: number
  issue_rate_pct: number
  delta_pp: number
  status: 'anomaly' | 'chronic_region' | 'normal'
  kelley_label: string
  orders_per_staff: number
  staff_count: number
  avg_prep_minutes: number
  open_cases: number
  sparkline: { month: string; label: string; rate_pct: number; neg_count: number; total: number }[]
  categories: Record<string, { rate_pct: number; neg_count: number; delta_pp: number; status: string }>
}

export interface IssuesOverviewResponse {
  selected_category: string
  selected_category_label: string
  selected_category_description: string
  platform_filter: string
  rules: AnalyticsRules
  kpis: {
    total_reviews: number
    avg_rating: number
    selected_neg_count: number
    region_avg_pct: number
    anomaly_branch_count: number
    anomaly_branches: {
      branch_id: number
      short_name: string
      rate_pct: number
      delta_pp: number
    }[]
    peak_branch_name: string
    peak_branch_rate: number
    peak_branch_delta: number
    mom_delta_pp: number
    active_open_cases: number
    selected_issue_open_cases: number
  }
  all_issues_summary?: {
    category: string
    label: string
    short: string
    total_neg: number
    region_avg_pct: number
    anomaly_count: number
  }
  categories_summary: CategorySummary[]
  map_branches: MapBranchPoint[]
  stacked_100: Stacked100Row[]
  platform_time_series: {
    months: string[]
    month_keys: string[]
    overall: TimePoint[]
    platforms: PlatformSeries[]
  }
  table_rows: TableBranchRow[]
  region_category_averages: Record<string, number>
}

export interface BranchDiagnosisResponse {
  branch: {
    id: number
    name: string
    short_name: string
    district: string
    address: string
    branch_type: string
    lat: number
    lng: number
    total_reviews: number
    avg_rating: number
  }
  branches_list: { id: number; short_name: string; name: string; rate_pct?: number; status?: string }[]
  selected_category: string
  selected_category_label: string
  all_issues_rate_pct?: number
  branch_open_cases?: {
    id: number
    case_code: string
    category: string
    category_label: string
    title: string
    current_step: number
    status: string
    baseline_rate_pct: number
    target_rate_pct: number
  }[]
  branch_categories: {
    category: string
    label: string
    short: string
    rate_pct: number
    region_avg_pct?: number
    neg_count: number
    delta_pp: number
    status: string
  }[]
  diagnosis: {
    kelley_type: string
    label: string
    academic_label: string
    owner: string
    tone: string
    summary: string
    status: string
    rate_pct: number
    region_avg_pct: number
    delta_pp: number
    neg_count: number
    total_reviews: number
    dominant_platform: string | null
    platform_breakdown: {
      platform: string
      label: string
      total: number
      neg_count: number
      rate_pct: number
    }[]
    pillars: {
      key: string
      question: string
      academic: string
      level: string
      is_alert: boolean
      detail: string
    }[]
  }
  top_sub_issues: { sub_issue: string; label: string; count: number }[]
  top_products: { product: string; count: number }[]
  branch_platform_series: {
    months: string[]
    platforms: PlatformSeries[]
  }
  operational_telemetry: {
    branch: {
      staff_count: number
      daily_orders: number
      orders_per_staff: number
      avg_prep_minutes: number
      courier_count: number
      data_source: string
    }
    region_avg: {
      staff_count: number
      daily_orders: number
      orders_per_staff: number
      avg_prep_minutes: number
      courier_count: number
      data_source: string
    }
    calibration_note: string
  }
  cross_analysis: {
    x_metric: string
    x_metric_meta: { label: string; unit: string; description: string }
    available_metrics: { key: string; label: string; unit: string; description: string }[]
    points: {
      branch_id: number
      branch_name: string
      is_selected: boolean
      month: string
      month_label: string
      x: number
      y: number
      review_count: number
      neg_count: number
    }[]
    regression: {
      n: number
      slope: number
      intercept: number
      r: number
      r_squared: number
      line_points: [number, number][]
      interpretation: string
    }
    branch_points?: {
      branch_id: number
      branch_name: string
      is_selected: boolean
      month: string
      month_label: string
      x: number
      y: number
      review_count: number
      neg_count: number
    }[]
    branch_regression?: {
      n: number
      slope: number
      intercept: number
      r: number
      r_squared: number
      line_points: [number, number][]
      interpretation: string
    }
    region_x_avg?: number
    region_y_avg?: number
    manager_takeaway?: string
  }
  llm_module: {
    status: 'coming_soon'
    title: string
    description: string
    planned_inputs: {
      branch: string
      category: string
      complaint_rate: string
      kelley_diagnosis: string
      top_sub_issues: string[]
      orders_per_staff: string
      avg_prep_minutes: string
      sample_quotes: string[]
    }
  }
}

export interface ReviewAspectItem {
  id: number
  category: string
  category_label: string
  sentiment: string
  sub_issue: string
  rationale_quote: string
  verified_by_analyst?: boolean
}

export interface ReviewItem {
  id: number
  review_code: string
  branch_id: number
  branch_name: string
  platform: string
  platform_label: string
  review_date: string
  rating: number
  text: string
  severity_flag: string
  mentioned_products: string[]
  aspects: ReviewAspectItem[]
}

export interface PaginatedReviewsResponse {
  total: number
  page: number
  page_size: number
  total_pages: number
  items: ReviewItem[]
}

export interface StepDefinition {
  step: number
  title: string
  owner: string
  description: string
}

export interface ActionCaseLog {
  id: number
  step_number: number
  action_type: string
  note: string
  actor_name: string
  actor_role: string
  actor_role_label: string
  created_at: string
}

export interface ActionCase {
  id: number
  case_code: string
  branch_id: number
  branch_name: string
  branch_full_name: string
  category: string
  category_label: string
  title: string
  root_cause_type: string
  root_cause_label: string
  root_cause_summary: string
  action_plan: string
  baseline_rate_pct: number
  target_rate_pct: number
  current_step: number
  status: 'waiting_manager_approval' | 'waiting_branch_feedback' | 'revision_requested' | 'closed'
  created_by_name: string
  created_at: string
  updated_at: string
  step_definitions: StepDefinition[]
  logs: ActionCaseLog[]
  simulation?: CaseSimulationComparison | null
}

export interface MyBranchOverviewResponse {
  branch: {
    id: number
    name: string
    short_name: string
    district: string
    address: string
    branch_type: string
  }
  kpis: {
    total_reviews: number
    avg_rating: number
    active_cases: number
    waiting_my_action: number
    top_issue_label: string
    top_issue_rate: number
  }
  operational: {
    staff_count: number
    daily_orders: number
    orders_per_staff: number
    avg_prep_minutes: number
    courier_count: number
  }
  category_breakdown: {
    category: string
    label: string
    short: string
    neg_count: number
    rate_pct: number
  }[]
  platform_breakdown?: {
    platform: string
    label: string
    total: number
    neg_count: number
    rate_pct: number
  }[]
  top_sub_issues?: { sub_issue: string; label: string; count: number }[]
  top_products?: { product: string; count: number }[]
  platform_time_series: {
    months: string[]
    platforms: PlatformSeries[]
  }
  recent_reviews: {
    id: number
    review_code: string
    platform: string
    review_date: string
    rating: number
    text: string
    severity_flag: string
    aspects: {
      id: number
      category: string
      category_label: string
      sub_issue: string
      rationale_quote: string
    }[]
  }[]
}

export interface OperationalMetricRecord {
  id: number
  branch_id: number
  branch_name: string
  month_key: string
  month_label: string
  staff_count: number
  daily_orders: number
  orders_per_staff: number
  avg_prep_minutes: number
  courier_count: number
  data_source: string
}

export interface AiActionStep {
  step_title: string
  detail: string
  owner: string
  timeframe: string
  staff_delta?: number
  prep_delta_min?: number
  process_weight?: number
}

export interface AiToolTraceItem {
  tool: string
  label: string
  args: Record<string, unknown>
  summary: string
}

export interface AiRecommendationPayload {
  executive_summary: string
  benchmark_insight?: string
  priority_level: 'kritik' | 'yuksek' | 'orta' | 'izleme'
  suggested_title: string
  suggested_target_rate_pct: number
  action_steps: AiActionStep[]
  evidence_highlights: string[]
  action_plan_draft: string
}

export interface AiRecommendationRecord {
  branch_id: number
  category: string
  model_used: string
  cached: boolean
  evidence_count: number
  manager_focus?: string
  tool_trace?: AiToolTraceItem[]
  generated_at: string
  recommendation: AiRecommendationPayload
}

export interface AiRecommendationResponse {
  recommendation_record: AiRecommendationRecord | null
  ai_status: {
    configured: boolean
    primary_model: string
    fallback_model: string
    mode?: string
    tools_count?: number
  }
}

/* ---------- Phase 1: Periodic Live Data Ingestion & Mock Provider ---------- */

export interface DemoScenarioMeta {
  label: string
  description: string
}

export interface DataSourceConnector {
  id: number
  name: string
  source_type: string
  endpoint_url: string
  api_key: string
  poll_interval_sec: number
  batch_size: number
  is_active: boolean
  activated_at: string | null
  last_synced_at: string | null
  last_status: 'idle' | 'ok' | 'error'
  last_error: string
  total_synced_count: number
  updated_at: string | null
}

export interface IngestionStatusResponse {
  is_demo_mode: boolean
  demo_scenario: string
  demo_target_branch_id: number | null
  any_active: boolean
  active_connectors: number
  live_review_count: number
  live_metric_count: number
  max_live_reviews: number
  latest_sync_at: string | null
}

export interface IngestionConnectorsResponse {
  workspace: {
    is_demo_mode: boolean
    demo_scenario: string
    demo_target_branch_id: number | null
    scenarios: Record<string, DemoScenarioMeta>
  }
  connectors: DataSourceConnector[]
  live_review_count: number
  live_metric_count: number
  max_live_reviews: number
  auto_pause_minutes: number
  branches: { id: number; short_name: string }[]
}

export interface IngestionRunLogItem {
  id: number
  connector_id: number
  connector_name: string
  source_type: string
  status: 'ok' | 'error' | 'skipped'
  records_fetched: number
  records_inserted: number
  absa_duration_ms: number
  scenario_used: string
  message: string
  created_at: string | null
}

export interface ConnectorTestResponse {
  ok: boolean
  latency_ms: number
  sample_count: number
  message: string
}

/* ---------- Phase 2: Monte Carlo Simulation & Bayesian Calibration ---------- */

export interface SimulationHistogramBin {
  bin_label: string
  bin_center: number
  count: number
  pct: number
  meets_target: boolean
}

export interface SimulationCalibrationItem {
  id: number | null
  category: string
  category_label: string
  intervention_type: 'staff_increase' | 'prep_reduction' | 'process_checklist' | 'combined'
  intervention_label: string
  prior_mean: number
  prior_std: number
  posterior_mean: number
  posterior_std: number
  sample_count: number
  success_count: number
  success_rate_pct: number | null
  avg_abs_error_pp: number
  confidence_score_pct: number
  is_calibrated: boolean
  updated_at: string | null
}

export interface SimulationRunResponse {
  run_id: number | null
  branch_id: number
  branch_name: string
  category: string
  category_label: string
  intervention_type: 'staff_increase' | 'prep_reduction' | 'process_checklist' | 'combined'
  intervention_label: string
  inputs: {
    delta_staff: number
    delta_prep_minutes: number
    checklist_adoption_pct: number
    target_rate_pct: number
    iterations: number
  }
  baseline: {
    rate_pct: number
    staff_count: number
    daily_orders: number
    orders_per_staff: number
    avg_prep_minutes: number
    projected_staff: number
    projected_orders_per_staff: number
    projected_prep_minutes: number
  }
  expected_rate_pct: number
  p10_rate_pct: number
  p50_rate_pct: number
  p90_rate_pct: number
  expected_delta_pp: number
  target_hit_prob_pct: number
  confidence_score_pct: number
  calibration_multiplier: number
  histogram: SimulationHistogramBin[]
  effect_breakdown: {
    staff_pp: number
    prep_pp: number
    checklist_pp: number
    raw_total_pp: number
    calibrated_total_pp: number
    ops_slope_used: number
    prep_slope_used: number
    noise_std_pp: number
  }
  calibration_summary: SimulationCalibrationItem
}

export interface SimulationHistoryItem {
  id: number
  branch_id: number
  branch_name: string
  category: string
  category_label: string
  case_id: number | null
  baseline_staff: number
  baseline_prep_minutes: number
  iterations: number
  histogram: SimulationHistogramBin[]
  created_at: string | null
  intervention_type: string
  intervention_label: string
  delta_staff: number
  delta_prep_minutes: number
  checklist_adoption_pct: number
  baseline_rate_pct: number
  target_rate_pct: number
  expected_rate_pct: number
  p10_rate_pct: number
  p50_rate_pct: number
  p90_rate_pct: number
  expected_delta_pp: number
  target_hit_prob_pct: number
  confidence_score_pct: number
  calibration_multiplier: number
  evaluation_status: 'pending' | 'evaluated'
  actual_rate_pct: number | null
  actual_delta_pp: number | null
  actual_sample_n: number
  prediction_error_pp: number | null
  accuracy_score_pct: number | null
  outcome_verdict: '' | 'exceeded' | 'on_target' | 'partial' | 'missed'
  verdict_label: string
  evaluated_at: string | null
}

export interface CaseSimulationComparison {
  run_id: number
  intervention_type: string
  intervention_label: string
  delta_staff: number
  delta_prep_minutes: number
  checklist_adoption_pct: number
  baseline_rate_pct: number
  target_rate_pct: number
  expected_rate_pct: number
  p10_rate_pct: number
  p50_rate_pct: number
  p90_rate_pct: number
  expected_delta_pp: number
  target_hit_prob_pct: number
  confidence_score_pct: number
  calibration_multiplier: number
  evaluation_status: 'pending' | 'evaluated'
  actual_rate_pct: number | null
  actual_delta_pp: number | null
  actual_sample_n: number
  prediction_error_pp: number | null
  accuracy_score_pct: number | null
  outcome_verdict: '' | 'exceeded' | 'on_target' | 'partial' | 'missed'
  verdict_label: string
  evaluated_at: string | null
  live_preview: {
    sample_n: number
    rate_pct: number | null
    delta_pp: number | null
    ready_to_evaluate: boolean
  }
  monthly_series?: {
    month: string
    label: string
    rate_pct: number
    total: number
    neg_count: number
    is_live: boolean
  }[]
}

export interface SimulationCalibrationsResponse {
  summary: {
    total_calibrations: number
    total_evaluated: number
    total_success: number
    overall_success_rate_pct: number
    avg_confidence_pct: number
    avg_abs_error_pp: number
  }
  items: SimulationCalibrationItem[]
}

export interface SimulationEvaluateResponse {
  run: SimulationHistoryItem
  sample_source: 'live_stream' | 'latest_month'
  observed_multiplier: number | null
  observation_std: number | null
  calibration_before: SimulationCalibrationItem
  calibration_after: SimulationCalibrationItem
  calibration_delta: {
    posterior_mean_delta: number
    posterior_std_delta: number
    confidence_delta_pct: number
  }
}

/* ---------- Phase 3: White-Label Workspace, Setup Wizard & CSV Import ---------- */

export interface WorkspaceBranding {
  is_demo_mode: boolean
  brand_name: string
  logo_data_url: string
  accent_color: string
  backdrop_url: string
  backdrop_position?: string
  branch_count: number
  review_count: number
  updated_at: string | null
}

export interface WorkspaceSetupResponse {
  access_token: string
  token_type: string
  user: User
  workspace: WorkspaceBranding
}

export interface CsvImportResponse {
  ok: boolean
  import_type: 'reviews' | 'metrics'
  imported_count: number
  skipped_count: number
  errors: string[]
  message: string
}
