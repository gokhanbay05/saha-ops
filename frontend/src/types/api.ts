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
