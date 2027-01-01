"""Future business modules live here.

Convention for upcoming module-by-module implementation:
    src/modules/<module_name>/
        routes.py       # Flask Blueprint mounted under API_PREFIX (/api/v1)
        controller.py   # Request parsing / response formatting (optional if thin)
        service.py      # Business rules, tenant scoping, atomic document orchestration
        repository.py   # Tenant-scoped MongoDB (PyMongo) queries
        models.py       # Typed dataclass document models (with tenant_id where tenant-owned)
        schemas.py      # Input/output validation

Do not place foundation infrastructure here.
"""
