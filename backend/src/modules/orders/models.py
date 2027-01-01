"""MongoDB document models (dataclasses) for Module 3: Orders and Designer Studio.

Consolidates orders, order_status_history, order_design_revisions, and
order_design_references into a single cohesive MongoDB aggregate document.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any

from src.database.mongo import (
    ensure_utc,
    from_decimal128,
    new_id,
    to_decimal128,
    today_iso,
    utcnow,
)


@dataclass(slots=True)
class OrderStatusHistory:
    """Immutable embedded entry of an order stage transition."""

    from_status: str
    to_status: str
    actor_name: str
    id: str = field(default_factory=new_id)
    actor_user_id: str | None = None
    note: str = ""
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> OrderStatusHistory:
        return cls(
            id=str(doc["id"]),
            from_status=str(doc["from_status"]),
            to_status=str(doc["to_status"]),
            actor_user_id=doc.get("actor_user_id"),
            actor_name=str(doc["actor_name"]),
            note=str(doc.get("note", "")),
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "from_status": self.from_status,
            "to_status": self.to_status,
            "actor_user_id": self.actor_user_id,
            "actor_name": self.actor_name,
            "note": self.note,
            "created_at": ensure_utc(self.created_at),
        }


@dataclass(slots=True)
class OrderDesignRevision:
    """Timestamped, attributable embedded revision of approved design instructions."""

    revision_number: int
    revision_label: str
    instructions: str
    updated_by_name: str
    id: str = field(default_factory=new_id)
    updated_by_user_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> OrderDesignRevision:
        return cls(
            id=str(doc["id"]),
            revision_number=int(doc["revision_number"]),
            revision_label=str(doc["revision_label"]),
            instructions=str(doc["instructions"]),
            updated_by_user_id=doc.get("updated_by_user_id"),
            updated_by_name=str(doc["updated_by_name"]),
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "revision_number": int(self.revision_number),
            "revision_label": self.revision_label,
            "instructions": self.instructions,
            "updated_by_user_id": self.updated_by_user_id,
            "updated_by_name": self.updated_by_name,
            "created_at": ensure_utc(self.created_at),
        }


@dataclass(slots=True)
class OrderDesignReference:
    """Validated embedded design swatch, sketch, or visual reference."""

    title: str
    reference_url: str
    uploaded_by_name: str
    id: str = field(default_factory=new_id)
    ref_type: str = "Reference"
    uploaded_by_user_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> OrderDesignReference:
        return cls(
            id=str(doc["id"]),
            title=str(doc["title"]),
            reference_url=str(doc["reference_url"]),
            ref_type=str(doc.get("ref_type", "Reference")),
            uploaded_by_user_id=doc.get("uploaded_by_user_id"),
            uploaded_by_name=str(doc["uploaded_by_name"]),
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "reference_url": self.reference_url,
            "ref_type": self.ref_type,
            "uploaded_by_user_id": self.uploaded_by_user_id,
            "uploaded_by_name": self.uploaded_by_name,
            "created_at": ensure_utc(self.created_at),
        }


@dataclass(slots=True)
class Order:
    """Tenant-scoped bespoke stitching order document with embedded workflow & design history."""

    tenant_id: str
    order_number: str
    customer_id: str
    garment_category: str
    promised_date: str
    original_promised_date: str
    agreed_price: Decimal
    id: str = field(default_factory=new_id)
    measurement_version_id: str | None = None
    measurement_version_label: str = "baseline"
    order_date: str = field(default_factory=today_iso)
    promised_time_label: str = ""
    priority: str = "Normal"
    stage: str = "Measured"
    assigned_membership_id: str | None = None
    design_notes: list[str] = field(default_factory=list)
    status_history: list[OrderStatusHistory] = field(default_factory=list)
    design_revisions: list[OrderDesignRevision] = field(default_factory=list)
    design_references: list[OrderDesignReference] = field(default_factory=list)
    cancellation_reason: str = ""
    handover_notes: str = ""
    delivered_at: datetime | None = None
    delivered_by_name: str | None = None
    idempotency_key: str | None = None
    created_by_user_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Order:
        price = from_decimal128(doc["agreed_price"])
        assert price is not None
        delivered = doc.get("delivered_at")
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            order_number=str(doc["order_number"]),
            customer_id=str(doc["customer_id"]),
            measurement_version_id=doc.get("measurement_version_id"),
            measurement_version_label=str(doc.get("measurement_version_label", "baseline")),
            garment_category=str(doc["garment_category"]),
            order_date=str(doc.get("order_date", today_iso())),
            promised_date=str(doc["promised_date"]),
            original_promised_date=str(doc["original_promised_date"]),
            promised_time_label=str(doc.get("promised_time_label", "")),
            priority=str(doc.get("priority", "Normal")),
            stage=str(doc.get("stage", "Measured")),
            assigned_membership_id=doc.get("assigned_membership_id"),
            agreed_price=price,
            design_notes=[str(n) for n in doc.get("design_notes", [])],
            status_history=[
                OrderStatusHistory.from_doc(h) for h in doc.get("status_history", [])
            ],
            design_revisions=[
                OrderDesignRevision.from_doc(r) for r in doc.get("design_revisions", [])
            ],
            design_references=[
                OrderDesignReference.from_doc(ref) for ref in doc.get("design_references", [])
            ],
            cancellation_reason=str(doc.get("cancellation_reason", "")),
            handover_notes=str(doc.get("handover_notes", "")),
            delivered_at=ensure_utc(delivered) if delivered is not None else None,
            delivered_by_name=doc.get("delivered_by_name"),
            idempotency_key=doc.get("idempotency_key"),
            created_by_user_id=doc.get("created_by_user_id"),
            created_at=ensure_utc(doc["created_at"]),
            updated_at=ensure_utc(doc["updated_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "order_number": self.order_number,
            "customer_id": self.customer_id,
            "measurement_version_id": self.measurement_version_id,
            "measurement_version_label": self.measurement_version_label,
            "garment_category": self.garment_category,
            "order_date": self.order_date,
            "promised_date": self.promised_date,
            "original_promised_date": self.original_promised_date,
            "promised_time_label": self.promised_time_label,
            "priority": self.priority,
            "stage": self.stage,
            "assigned_membership_id": self.assigned_membership_id,
            "agreed_price": to_decimal128(self.agreed_price),
            "design_notes": [str(n) for n in self.design_notes],
            "status_history": [h.to_doc() for h in self.status_history],
            "design_revisions": [r.to_doc() for r in self.design_revisions],
            "design_references": [ref.to_doc() for ref in self.design_references],
            "cancellation_reason": self.cancellation_reason,
            "handover_notes": self.handover_notes,
            "delivered_at": (
                ensure_utc(self.delivered_at) if self.delivered_at is not None else None
            ),
            "delivered_by_name": self.delivered_by_name,
            "idempotency_key": self.idempotency_key,
            "created_by_user_id": self.created_by_user_id,
            "created_at": ensure_utc(self.created_at),
            "updated_at": ensure_utc(self.updated_at),
        }
