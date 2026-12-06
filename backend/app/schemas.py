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
    branch_type: str = Field(..., min_length=2, max_length=80)
    staff_count: int = Field(..., ge=3, le=80)
    courier_count: int = Field(..., ge=1, le=40)


class AspectUpdate(BaseModel):
    category: str
    sentiment: str
    sub_issue: str = ""
    verified_by_analyst: bool = True


class CaseCreateRequest(BaseModel):
    branch_id: int
    category: str
    title: str = Field(..., min_length=3, max_length=200)
    root_cause_type: str = "ic_sistemik"
    root_cause_summary: str = ""
    action_plan: str = Field(..., min_length=5)
    target_rate_pct: float | None = None
    note: str = ""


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
