from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Region(Base):
    __tablename__ = "regions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False, unique=True)
    city = Column(String(80), nullable=False, default="Ankara")

    branches = relationship("Branch", back_populates="region")


class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    code = Column(String(60), nullable=False, unique=True)
    name = Column(String(160), nullable=False, unique=True)
    short_name = Column(String(80), nullable=False)
    district = Column(String(80), nullable=False, default="Çankaya")
    address = Column(String(255), nullable=False, default="")
    branch_type = Column(String(80), nullable=False, default="Cadde")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)

    region = relationship("Region", back_populates="branches")
    reviews = relationship("Review", back_populates="branch")
    operational_metrics = relationship("BranchOperationalMetric", back_populates="branch")
    action_cases = relationship("ActionCase", back_populates="branch")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(160), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False)
    title = Column(String(120), nullable=False, default="")
    # Roles: "group_manager" | "branch_manager" | "analyst"
    role = Column(String(40), nullable=False, index=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    branch = relationship("Branch")
    region = relationship("Region")


class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    review_code = Column(String(40), nullable=False, unique=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    platform = Column(String(40), nullable=False, index=True)  # yemeksepeti | trendyol | migros
    review_date = Column(String(20), nullable=False, index=True)  # YYYY-MM-DD
    month_key = Column(String(7), nullable=False, index=True)  # YYYY-MM
    rating = Column(Float, nullable=False)
    text = Column(Text, nullable=False)
    severity_flag = Column(String(20), nullable=False, default="low")  # low | medium | high
    mentioned_products_json = Column(Text, nullable=False, default="[]")
    data_origin = Column(String(20), nullable=False, default="real", index=True)  # real | synthetic
    is_live_stream = Column(Boolean, nullable=False, default=False, index=True)

    branch = relationship("Branch", back_populates="reviews")
    aspects = relationship("ReviewAspect", back_populates="review", cascade="all, delete-orphan")


class ReviewAspect(Base):
    __tablename__ = "review_aspects"

    id = Column(Integer, primary_key=True, index=True)
    review_id = Column(Integer, ForeignKey("reviews.id"), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    sentiment = Column(String(20), nullable=False, index=True)  # negative | positive | neutral
    sub_issue = Column(String(120), nullable=False, default="")
    rationale_quote = Column(Text, nullable=False, default="")
    verified_by_analyst = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    review = relationship("Review", back_populates="aspects")


class BranchOperationalMetric(Base):
    __tablename__ = "branch_operational_metrics"
    __table_args__ = (UniqueConstraint("branch_id", "month_key", name="uq_branch_month_metric"),)

    id = Column(Integer, primary_key=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    month_key = Column(String(7), nullable=False, index=True)  # YYYY-MM
    staff_count = Column(Integer, nullable=False)
    daily_orders = Column(Integer, nullable=False)
    avg_prep_minutes = Column(Float, nullable=False)
    courier_count = Column(Integer, nullable=False)
    # "calibrated_synthetic" | "analyst_updated" | "erp_live"
    data_source = Column(String(40), nullable=False, default="calibrated_synthetic")
    is_live_stream = Column(Boolean, nullable=False, default=False, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    branch = relationship("Branch", back_populates="operational_metrics")


class AnalyticsRule(Base):
    __tablename__ = "analytics_rules"

    id = Column(Integer, primary_key=True, index=True)
    anomaly_delta_pp = Column(Float, nullable=False, default=4.0)
    chronic_threshold_pct = Column(Float, nullable=False, default=25.0)
    consistency_min_months = Column(Integer, nullable=False, default=2)
    single_channel_gap_pp = Column(Float, nullable=False, default=15.0)
    min_reviews_for_trend = Column(Integer, nullable=False, default=5)
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    updated_by = relationship("User")


class ActionCase(Base):
    __tablename__ = "action_cases"

    id = Column(Integer, primary_key=True, index=True)
    case_code = Column(String(30), nullable=False, unique=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    root_cause_type = Column(String(40), nullable=False, default="ic_sistemik")
    root_cause_summary = Column(Text, nullable=False, default="")
    action_plan = Column(Text, nullable=False, default="")
    baseline_rate_pct = Column(Float, nullable=False, default=0.0)
    target_rate_pct = Column(Float, nullable=False, default=0.0)
    # 1: Kök Neden Onayı | 2: Aksiyon Planı Onayı | 3: Saha Uygulaması & Geri Bildirim | 4: Etki Kontrolü & Kapanış
    current_step = Column(Integer, nullable=False, default=1)
    # "waiting_manager_approval" | "waiting_branch_feedback" | "revision_requested" | "closed"
    status = Column(String(40), nullable=False, default="waiting_manager_approval", index=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    branch = relationship("Branch", back_populates="action_cases")
    created_by = relationship("User")
    logs = relationship(
        "ActionStepLog",
        back_populates="action_case",
        cascade="all, delete-orphan",
        order_by="ActionStepLog.created_at.asc()",
    )


class ActionStepLog(Base):
    __tablename__ = "action_step_logs"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("action_cases.id"), nullable=False, index=True)
    step_number = Column(Integer, nullable=False)
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    # "created" | "approved" | "revision_requested" | "branch_feedback" | "reopened" | "closed" | "plan_updated"
    action_type = Column(String(40), nullable=False)
    note = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    action_case = relationship("ActionCase", back_populates="logs")
    actor = relationship("User")


class AiRecommendation(Base):
    __tablename__ = "ai_recommendations"
    __table_args__ = (UniqueConstraint("branch_id", "category", name="uq_ai_rec_branch_cat"),)

    id = Column(Integer, primary_key=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    model_used = Column(String(80), nullable=False)
    payload_json = Column(Text, nullable=False)
    tool_trace_json = Column(Text, nullable=False, default="[]")
    manager_focus = Column(Text, nullable=False, default="")
    evidence_count = Column(Integer, nullable=False, default=0)
    generated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    branch = relationship("Branch")
    generated_by = relationship("User")


class AnalyticsRuleLog(Base):
    __tablename__ = "analytics_rule_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    changes_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    actor = relationship("User")


class AbsaGoldDataset(Base):
    __tablename__ = "absa_gold_dataset"

    id = Column(Integer, primary_key=True, index=True)
    review_id = Column(Integer, ForeignKey("reviews.id"), nullable=False, index=True)
    aspect_id = Column(Integer, nullable=True)
    action = Column(String(30), nullable=False, default="verified")  # verified | updated | added | deleted
    old_category = Column(String(60), nullable=False, default="")
    new_category = Column(String(60), nullable=False, default="")
    old_sentiment = Column(String(20), nullable=False, default="")
    new_sentiment = Column(String(20), nullable=False, default="")
    sub_issue = Column(String(120), nullable=False, default="")
    rationale_quote = Column(Text, nullable=False, default="")
    verified_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    review = relationship("Review")
    verified_by = relationship("User")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    # rules | data | absa | organization | users | security | actions
    category = Column(String(40), nullable=False, index=True)
    action = Column(String(60), nullable=False, index=True)
    summary = Column(Text, nullable=False)
    target_label = Column(String(120), nullable=False, default="")
    detail_json = Column(Text, nullable=False, default="{}")
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    actor_name = Column(String(120), nullable=False, default="Sistem")
    actor_role = Column(String(40), nullable=False, default="system")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    actor = relationship("User")


class WorkspaceConfig(Base):
    """Global workspace settings controlling demo mode, active demo scenario, and white-label branding."""

    __tablename__ = "workspace_config"

    id = Column(Integer, primary_key=True, index=True)
    is_demo_mode = Column(Boolean, nullable=False, default=True)
    brand_name = Column(String(120), nullable=False, default="saha")
    logo_data_url = Column(Text, nullable=False, default="")
    accent_color = Column(String(20), nullable=False, default="#171717")
    backdrop_url = Column(Text, nullable=False, default="/wallpapers/default-backdrop.jpg")
    backdrop_position = Column(String(32), nullable=False, default="50% 50%")
    demo_scenario = Column(String(40), nullable=False, default="normal")
    demo_target_branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    demo_target_branch = relationship("Branch")


class DataSourceConnector(Base):
    """Configured external REST endpoints polled periodically by the background ingestion worker."""

    __tablename__ = "data_source_connectors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    # "reviews" | "pos_kds"
    source_type = Column(String(30), nullable=False, unique=True, index=True)
    endpoint_url = Column(String(500), nullable=False)
    api_key = Column(String(255), nullable=False, default="")
    poll_interval_sec = Column(Integer, nullable=False, default=20)
    batch_size = Column(Integer, nullable=False, default=3)
    is_active = Column(Boolean, nullable=False, default=False, index=True)
    activated_at = Column(DateTime(timezone=True), nullable=True)
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    # "idle" | "ok" | "error"
    last_status = Column(String(30), nullable=False, default="idle")
    last_error = Column(Text, nullable=False, default="")
    total_synced_count = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    logs = relationship(
        "IngestionRunLog",
        back_populates="connector",
        cascade="all, delete-orphan",
        order_by="IngestionRunLog.created_at.desc()",
    )


class IngestionRunLog(Base):
    """Audit trail of every periodic ingestion poll and ABSA classification execution."""

    __tablename__ = "ingestion_run_logs"

    id = Column(Integer, primary_key=True, index=True)
    connector_id = Column(Integer, ForeignKey("data_source_connectors.id"), nullable=False, index=True)
    # "ok" | "error" | "skipped"
    status = Column(String(20), nullable=False, default="ok", index=True)
    records_fetched = Column(Integer, nullable=False, default=0)
    records_inserted = Column(Integer, nullable=False, default=0)
    absa_duration_ms = Column(Integer, nullable=False, default=0)
    scenario_used = Column(String(40), nullable=False, default="")
    message = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    connector = relationship("DataSourceConnector", back_populates="logs")


class SimulationCalibration(Base):
    """Normal-Normal conjugate Bayesian posterior tracking real-world intervention effectiveness."""

    __tablename__ = "simulation_calibrations"
    __table_args__ = (
        UniqueConstraint("category", "intervention_type", name="uq_sim_calib_cat_type"),
    )

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String(60), nullable=False, index=True)
    # "staff_increase" | "prep_reduction" | "process_checklist" | "combined"
    intervention_type = Column(String(40), nullable=False, index=True)
    prior_mean = Column(Float, nullable=False, default=1.0)
    prior_std = Column(Float, nullable=False, default=0.25)
    posterior_mean = Column(Float, nullable=False, default=1.0)
    posterior_std = Column(Float, nullable=False, default=0.25)
    sample_count = Column(Integer, nullable=False, default=0)
    success_count = Column(Integer, nullable=False, default=0)
    avg_abs_error_pp = Column(Float, nullable=False, default=0.0)
    confidence_score_pct = Column(Float, nullable=False, default=55.0)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class SimulationRun(Base):
    """Saved Monte Carlo What-If simulation run with optional ActionCase link and post-action verification."""

    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    case_id = Column(Integer, ForeignKey("action_cases.id"), nullable=True, index=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    # What-If parameters
    baseline_rate_pct = Column(Float, nullable=False)
    baseline_staff = Column(Integer, nullable=False)
    baseline_prep_minutes = Column(Float, nullable=False)
    delta_staff = Column(Integer, nullable=False, default=0)
    delta_prep_minutes = Column(Float, nullable=False, default=0.0)
    checklist_adoption_pct = Column(Float, nullable=False, default=0.0)
    target_rate_pct = Column(Float, nullable=False)
    intervention_type = Column(String(40), nullable=False, default="combined")

    # Monte Carlo distribution outputs
    iterations = Column(Integer, nullable=False, default=1000)
    expected_rate_pct = Column(Float, nullable=False)
    p10_rate_pct = Column(Float, nullable=False)
    p50_rate_pct = Column(Float, nullable=False)
    p90_rate_pct = Column(Float, nullable=False)
    expected_delta_pp = Column(Float, nullable=False)
    target_hit_prob_pct = Column(Float, nullable=False)
    confidence_score_pct = Column(Float, nullable=False, default=55.0)
    calibration_multiplier = Column(Float, nullable=False, default=1.0)
    histogram_json = Column(Text, nullable=False, default="[]")

    # Predicted vs. Actual evaluation
    # "pending" | "evaluated"
    evaluation_status = Column(String(20), nullable=False, default="pending", index=True)
    actual_rate_pct = Column(Float, nullable=True)
    actual_delta_pp = Column(Float, nullable=True)
    actual_sample_n = Column(Integer, nullable=False, default=0)
    prediction_error_pp = Column(Float, nullable=True)
    accuracy_score_pct = Column(Float, nullable=True)
    # "" | "exceeded" | "on_target" | "partial" | "missed"
    outcome_verdict = Column(String(30), nullable=False, default="")
    evaluated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    branch = relationship("Branch")
    action_case = relationship("ActionCase")
    created_by = relationship("User")
