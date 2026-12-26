import json
from typing import Any
from sqlalchemy.orm import Session, joinedload

from app.models import (
    AbsaGoldDataset,
    ActionCase,
    ActionStepLog,
    AnalyticsRuleLog,
    AuditLog,
    User,
)

AUDIT_CATEGORY_LABELS = {
    "rules": "Kural & Eşikler",
    "data": "Veri Denetimi",
    "absa": "ABSA Doğrulama",
    "organization": "Organizasyon",
    "users": "Kullanıcı & Rol",
    "security": "Hesap & Güvenlik",
    "actions": "Aksiyon Süreci",
}

AUDIT_ROLE_LABELS = {
    "super_admin": "Sistem Yöneticisi",
    "analyst": "Veri Analisti",
    "group_manager": "Grup Müdürü",
    "branch_manager": "Şube Müdürü",
    "system": "Sistem",
}


def log_audit(
    db: Session,
    *,
    category: str,
    action: str,
    summary: str,
    actor: User | None = None,
    target_label: str = "",
    detail: dict[str, Any] | None = None,
) -> AuditLog:
    entry = AuditLog(
        category=category,
        action=action,
        summary=summary,
        target_label=target_label or "",
        detail_json=json.dumps(detail or {}, ensure_ascii=False),
        actor_id=actor.id if actor else None,
        actor_name=actor.full_name if actor else "Sistem",
        actor_role=actor.role if actor else "system",
    )
    db.add(entry)
    return entry


def backfill_initial_audit_logs(db: Session) -> None:
    """Populate audit_logs once from existing real domain logs if empty."""
    if db.query(AuditLog).count() > 0:
        return

    # 1. Existing ActionStepLog entries
    step_logs = (
        db.query(ActionStepLog)
        .options(joinedload(ActionStepLog.actor), joinedload(ActionStepLog.action_case).joinedload(ActionCase.branch))
        .order_by(ActionStepLog.created_at.asc())
        .all()
    )
    for sl in step_logs:
        case = sl.action_case
        branch_name = case.branch.short_name if (case and case.branch) else ""
        target = f"{case.case_code} · {branch_name}" if case else ""
        db.add(
            AuditLog(
                category="actions",
                action=f"case_{sl.action_type}",
                summary=sl.note or f"Adım {sl.step_number} güncellendi.",
                target_label=target,
                detail_json=json.dumps({"step": sl.step_number, "type": sl.action_type}, ensure_ascii=False),
                actor_id=sl.actor_user_id,
                actor_name=sl.actor.full_name if sl.actor else "Sistem",
                actor_role=sl.actor.role if sl.actor else "system",
                created_at=sl.created_at,
            )
        )

    # 2. Existing AnalyticsRuleLog entries
    rule_logs = (
        db.query(AnalyticsRuleLog)
        .options(joinedload(AnalyticsRuleLog.actor))
        .order_by(AnalyticsRuleLog.created_at.asc())
        .all()
    )
    for rl in rule_logs:
        db.add(
            AuditLog(
                category="rules",
                action="rules_updated",
                summary="Analiz kural eşikleri güncellendi.",
                target_label="Kural & Eşikler",
                detail_json=rl.changes_json or "{}",
                actor_id=rl.actor_user_id,
                actor_name=rl.actor.full_name if rl.actor else "Sistem",
                actor_role=rl.actor.role if rl.actor else "system",
                created_at=rl.created_at,
            )
        )

    # 3. Existing AbsaGoldDataset entries
    gold_rows = (
        db.query(AbsaGoldDataset)
        .options(joinedload(AbsaGoldDataset.verified_by), joinedload(AbsaGoldDataset.review))
        .order_by(AbsaGoldDataset.created_at.asc())
        .all()
    )
    for g in gold_rows:
        rev_code = g.review.review_code if g.review else f"REV-{g.review_id}"
        act_label = (
            "doğrulandı"
            if g.action == "verified"
            else "güncellendi"
            if g.action == "updated"
            else "eklendi"
            if g.action == "added"
            else "silindi"
        )
        db.add(
            AuditLog(
                category="absa",
                action=f"aspect_{g.action}",
                summary=f"{rev_code} yorum etiketi {act_label} ({g.sub_issue or g.new_category or g.old_category}).",
                target_label=rev_code,
                detail_json=json.dumps({"action": g.action, "category": g.new_category or g.old_category, "sub_issue": g.sub_issue}, ensure_ascii=False),
                actor_id=g.verified_by_id,
                actor_name=g.verified_by.full_name if g.verified_by else "Sistem",
                actor_role=g.verified_by.role if g.verified_by else "system",
                created_at=g.created_at,
            )
        )

    db.commit()
