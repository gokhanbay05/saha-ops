from datetime import datetime
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    title: str
    role: str
    region_id: int | None = None
    region_name: str | None = None
    branch_id: int | None = None
    branch_name: str | None = None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=120)
    email: str | None = Field(None, min_length=5, max_length=160)
    current_password: str | None = None
    new_password: str | None = Field(None, min_length=4, max_length=80)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)


class AnalyticsRuleUpdate(BaseModel):
    anomaly_delta_pp: float = Field(..., ge=1.0, le=25.0)
    chronic_threshold_pct: float = Field(..., ge=5.0, le=80.0)
    consistency_min_months: int = Field(..., ge=1, le=6)
    single_channel_gap_pp: float = Field(..., ge=5.0, le=45.0)
    min_reviews_for_trend: int = Field(..., ge=1, le=30)


class OperationalMetricUpdate(BaseModel):
    staff_count: int = Field(..., ge=3, le=80)
    daily_orders: int = Field(..., ge=20, le=2000)
    avg_prep_minutes: float = Field(..., ge=3.0, le=60.0)
    courier_count: int = Field(..., ge=1, le=40)


class BranchProfileUpdate(BaseModel):
    staff_count: int = Field(..., ge=3, le=80)
    branch_type: str | None = None
    courier_count: int | None = None


class RegionCreateRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    city: str = Field("Ankara", min_length=2, max_length=80)


class BranchCreateRequest(BaseModel):
    short_name: str = Field(..., min_length=2, max_length=80)
    address: str = Field(..., min_length=3, max_length=255)
    district: str = Field("Çankaya", min_length=2, max_length=80)
    region_id: int | None = None
    lat: float = Field(..., ge=39.5, le=40.3)
    lng: float = Field(..., ge=32.4, le=33.2)
    staff_count: int = Field(14, ge=3, le=80)
    daily_orders: int = Field(320, ge=20, le=2000)
    avg_prep_minutes: float = Field(13.5, ge=3.0, le=60.0)


class UserCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=4, max_length=80)
    role: str = Field("branch_manager")
    region_id: int | None = None
    branch_id: int | None = None
    replace_existing: bool = False


class UserReassignRequest(BaseModel):
    region_id: int | None = None
    branch_id: int | None = None
    replace_existing: bool = False


class AspectUpdate(BaseModel):
    category: str
    sentiment: str
    sub_issue: str = ""
    rationale_quote: str | None = None
    verified_by_analyst: bool = True


class AspectCreateRequest(BaseModel):
    review_id: int
    category: str
    sentiment: str = "negative"
    sub_issue: str = ""
    rationale_quote: str = ""


class CaseCreateRequest(BaseModel):
    branch_id: int
    category: str
    title: str = Field(..., min_length=3, max_length=200)
    root_cause_type: str = "ic_sistemik"
    root_cause_summary: str = ""
    action_plan: str = Field(..., min_length=5)
    target_rate_pct: float | None = None
    note: str = ""
    simulation_run_id: int | None = None


class StepActionRequest(BaseModel):
    note: str = ""
    action_plan: str | None = None
    target_rate_pct: float | None = None


class CaseLogOut(BaseModel):
    id: int
    step_number: int
    action_type: str
    note: str
    actor_name: str
    actor_role: str
    created_at: datetime


class AiRecommendRequest(BaseModel):
    branch_id: int
    category: str
    force_refresh: bool = False
    manager_focus: str = ""


class AssistantChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=1200)


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=600)
    active_tab: str = Field("", max_length=60)
    active_branch_id: int | None = None
    active_category: str = Field("", max_length=60)
    history: list[AssistantChatMessage] = Field(default_factory=list, max_length=12)


class ConnectorUpdateRequest(BaseModel):
    endpoint_url: str | None = Field(None, min_length=8, max_length=500)
    api_key: str | None = Field(None, max_length=255)
    poll_interval_sec: int | None = Field(None, ge=10, le=3600)
    batch_size: int | None = Field(None, ge=1, le=10)
    is_active: bool | None = None


class DemoScenarioUpdateRequest(BaseModel):
    demo_scenario: str = Field(..., min_length=3, max_length=40)
    demo_target_branch_id: int | None = None


class SimulationRequest(BaseModel):
    branch_id: int
    category: str
    delta_staff: int = Field(0, ge=-5, le=10)
    delta_prep_minutes: float = Field(0.0, ge=-8.0, le=5.0)
    checklist_adoption_pct: float = Field(0.0, ge=0.0, le=100.0)
    target_rate_pct: float | None = Field(None, ge=1.0, le=95.0)
    iterations: int = Field(1000, ge=200, le=3000)
    save_run: bool = False
    case_id: int | None = None


class SimulationEvaluateRequest(BaseModel):
    force_include_all_recent: bool = False


class WorkspaceBrandingUpdate(BaseModel):
    brand_name: str = Field(..., min_length=1, max_length=120)
    logo_data_url: str = Field("", max_length=600_000)
    accent_color: str = Field("#171717", min_length=4, max_length=20)
    backdrop_url: str = Field("/wallpapers/default-backdrop.jpg", max_length=2_000_000)
    backdrop_position: str = Field("50% 50%", max_length=32)


class WorkspaceSetupBranch(BaseModel):
    short_name: str = Field(..., min_length=2, max_length=80)
    district: str = Field("Merkez", min_length=2, max_length=80)
    address: str = Field("", max_length=255)
    staff_count: int = Field(12, ge=3, le=80)
    lat: float | None = None
    lng: float | None = None


class WorkspaceSetupRequest(BaseModel):
    brand_name: str = Field(..., min_length=2, max_length=120)
    logo_data_url: str = Field("", max_length=600_000)
    accent_color: str = Field("#171717", min_length=4, max_length=20)
    backdrop_url: str = Field("/wallpapers/default-backdrop.jpg", max_length=2_000_000)
    backdrop_position: str = Field("50% 50%", max_length=32)
    admin_full_name: str = Field(..., min_length=2, max_length=120)
    admin_email: str = Field(..., min_length=5, max_length=160)
    admin_password: str = Field(..., min_length=4, max_length=80)
    region_name: str = Field("", max_length=120)
    city: str = Field("İstanbul", max_length=80)
    branches: list[WorkspaceSetupBranch] = Field(default_factory=list)
    platforms: list[str] = Field(default_factory=lambda: ["yemeksepeti", "trendyol", "migros", "pos_kds"])
