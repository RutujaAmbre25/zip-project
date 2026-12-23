"""Application logging configuration with text and JSON formatters."""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

from flask import g, has_request_context

_RESERVED_RECORD_ATTRS = frozenset(logging.makeLogRecord({}).__dict__.keys()) | {
    "message",
    "asctime",
}


class _RequestContextFilter(logging.Filter):
    """Attach request correlation ID to log records when in a request context."""

    def filter(self, record: logging.LogRecord) -> bool:
        request_id = getattr(g, "request_id", None) if has_request_context() else None
        record.request_id = request_id or "-"
        return True


class _JsonLogFormatter(logging.Formatter):
    """Format log records as compact JSON lines."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", "-"),
        }
        for key, value in record.__dict__.items():
            if key not in _RESERVED_RECORD_ATTRS and key != "request_id":
                payload[key] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


class _TextLogFormatter(logging.Formatter):
    """Format log records as readable lines for local development."""

    def __init__(self) -> None:
        super().__init__(
            fmt="%(asctime)s %(levelname)-8s [%(request_id)s] %(name)s: %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )


def configure_logging(level: str = "INFO", log_format: str = "text") -> logging.Logger:
    """Configure the root StitchEase logger idempotently."""
    root_logger = logging.getLogger("stitchease")
    root_logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    root_logger.propagate = False

    formatter: logging.Formatter = (
        _JsonLogFormatter() if log_format == "json" else _TextLogFormatter()
    )

    if root_logger.handlers:
        for handler in root_logger.handlers:
            handler.setFormatter(formatter)
        return root_logger

    stream_handler = logging.StreamHandler(sys.stdout)
    stream_handler.setFormatter(formatter)
    stream_handler.addFilter(_RequestContextFilter())
    root_logger.addHandler(stream_handler)
    return root_logger


def get_logger(name: str) -> logging.Logger:
    """Return a child logger under the StitchEase namespace."""
    if name.startswith("stitchease."):
        return logging.getLogger(name)
    return logging.getLogger(f"stitchease.{name}")
