"""Plans: what the owner sees, what they can ask for, and the admin who approves it."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import billing
from app.db import get_db
from app.deps import get_current_admin, get_current_user, get_owned_shop
from app.models import PlanRequest, Shop, User

router = APIRouter(tags=["plans"])


class PlanRequestIn(BaseModel):
    method: str = "instapay"
    reference: str = ""
    note: str = ""


class PlanDecisionIn(BaseModel):
    approve: bool


def _request_out(request: PlanRequest, shop: Shop | None = None) -> dict:
    return {
        "id": request.id,
        "shop_id": request.shop_id,
        "shop_slug": shop.slug if shop else "",
        "shop_name": shop.name_ar if shop else "",
        "plan": request.plan,
        "method": request.method,
        "amount": float(request.amount),
        "reference": request.reference,
        "note": request.note,
        "status": request.status,
        "created_at": request.created_at,
        "decided_at": request.decided_at,
        "decided_by": request.decided_by,
    }


@router.get("/shops/{slug}/plan")
def my_plan(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    """The plan, the limits, what is used, and how to move up."""
    shop = get_owned_shop(slug, db, user)
    data = billing.summary(db, shop)
    data["instructions"] = billing.provider().instructions(shop)
    pending = billing.pending_request(db, shop)
    data["pending_request"] = _request_out(pending) if pending else None
    return data


@router.post("/shops/{slug}/plan/requests", status_code=201)
def ask_for_plan(
    slug: str,
    payload: PlanRequestIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """The merchant says they transferred the amount; an admin confirms it."""
    shop = get_owned_shop(slug, db, user)
    if billing.plan_of(db, shop) == "pro":
        raise HTTPException(status_code=409, detail="plan_already_pro")
    if billing.pending_request(db, shop) is not None:
        raise HTTPException(status_code=409, detail="plan_request_pending")
    if payload.method not in ("instapay", "vodafone_cash"):
        raise HTTPException(status_code=422, detail="plan_bad_method")
    if not payload.reference.strip():
        raise HTTPException(status_code=422, detail="plan_reference_required")
    request = billing.provider().start_request(db, shop, payload.method, payload.reference, payload.note)
    return _request_out(request, shop)


@router.get("/admin/plan-requests")
def all_requests(
    status: str = "pending",
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> list[dict]:
    query = select(PlanRequest).order_by(PlanRequest.created_at.desc())
    if status in ("pending", "approved", "rejected"):
        query = query.where(PlanRequest.status == status)
    rows = list(db.scalars(query.limit(100)).all())
    shops = {shop.id: shop for shop in db.scalars(select(Shop)).all()}
    return [_request_out(row, shops.get(row.shop_id)) for row in rows]


@router.post("/admin/plan-requests/{request_id}/decide")
def decide(
    request_id: int,
    payload: PlanDecisionIn,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Approving turns the shop's plan on for the next period."""
    request = db.get(PlanRequest, request_id)
    if request is None:
        raise HTTPException(status_code=404, detail="plan_request_missing")
    if request.status != "pending":
        raise HTTPException(status_code=409, detail="plan_request_decided")
    billing.provider().decide(db, request, payload.approve, admin.email)
    shop = db.get(Shop, request.shop_id)
    return _request_out(request, shop)
