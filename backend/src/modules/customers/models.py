"""MongoDB document models (dataclasses) for Module 2: Customers and Versioned Measurements."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any

from src.database.mongo import ensure_utc, from_decimal128, new_id, to_decimal128, today_iso, utcnow


@dataclass(slots=True)
class Customer:
    """Tenant-scoped tailoring customer profile."""

    tenant_id: str
    customer_code: str
    name: str
    phone: str
    phone_normalized: str
    id: str = field(default_factory=new_id)
    email: str = ""
    address: str = ""
    tier: str = "Standard"
    notes: str = ""
    is_archived: bool = False
    last_visit_date: str = field(default_factory=today_iso)
    created_by_user_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Customer:
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            customer_code=str(doc["customer_code"]),
            name=str(doc["name"]),
            phone=str(doc["phone"]),
            phone_normalized=str(doc["phone_normalized"]),
            email=str(doc.get("email", "")),
            address=str(doc.get("address", "")),
            tier=str(doc.get("tier", "Standard")),
            notes=str(doc.get("notes", "")),
            is_archived=bool(doc.get("is_archived", False)),
            last_visit_date=str(doc.get("last_visit_date", today_iso())),
            created_by_user_id=doc.get("created_by_user_id"),
            created_at=ensure_utc(doc["created_at"]),
            updated_at=ensure_utc(doc["updated_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "customer_code": self.customer_code,
            "name": self.name,
            "phone": self.phone,
            "phone_normalized": self.phone_normalized,
            "email": self.email,
            "address": self.address,
            "tier": self.tier,
            "notes": self.notes,
            "is_archived": bool(self.is_archived),
            "last_visit_date": self.last_visit_date,
            "created_by_user_id": self.created_by_user_id,
            "created_at": ensure_utc(self.created_at),
            "updated_at": ensure_utc(self.updated_at),
        }


@dataclass(slots=True)
class MeasurementVersion:
    """Immutable dated measurement snapshot belonging to a customer and tenant."""

    tenant_id: str
    customer_id: str
    version_number: int
    version_label: str
    garment_category: str
    unit: str
    chest_bust: Decimal
    waist: Decimal
    length: Decimal
    recorded_by_name: str
    id: str = field(default_factory=new_id)
    recorded_date: str = field(default_factory=today_iso)
    session_label: str = "Fit Session"
    shoulder: Decimal | None = None
    sleeve: Decimal | None = None
    hip: Decimal | None = None
    fit_notes: str = ""
    recorded_by_user_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> MeasurementVersion:
        chest = from_decimal128(doc["chest_bust"])
        waist = from_decimal128(doc["waist"])
        length = from_decimal128(doc["length"])
        assert chest is not None and waist is not None and length is not None
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            customer_id=str(doc["customer_id"]),
            version_number=int(doc["version_number"]),
            version_label=str(doc["version_label"]),
            recorded_date=str(doc.get("recorded_date", today_iso())),
            session_label=str(doc.get("session_label", "Fit Session")),
            garment_category=str(doc["garment_category"]),
            unit=str(doc["unit"]),
            chest_bust=chest,
            waist=waist,
            length=length,
            shoulder=from_decimal128(doc.get("shoulder")),
            sleeve=from_decimal128(doc.get("sleeve")),
            hip=from_decimal128(doc.get("hip")),
            fit_notes=str(doc.get("fit_notes", "")),
            recorded_by_user_id=doc.get("recorded_by_user_id"),
            recorded_by_name=str(doc["recorded_by_name"]),
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "customer_id": self.customer_id,
            "version_number": int(self.version_number),
            "version_label": self.version_label,
            "recorded_date": self.recorded_date,
            "session_label": self.session_label,
            "garment_category": self.garment_category,
            "unit": self.unit,
            "chest_bust": to_decimal128(self.chest_bust),
            "waist": to_decimal128(self.waist),
            "length": to_decimal128(self.length),
            "shoulder": to_decimal128(self.shoulder),
            "sleeve": to_decimal128(self.sleeve),
            "hip": to_decimal128(self.hip),
            "fit_notes": self.fit_notes,
            "recorded_by_user_id": self.recorded_by_user_id,
            "recorded_by_name": self.recorded_by_name,
            "created_at": ensure_utc(self.created_at),
        }
