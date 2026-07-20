"""Canonical football program registry — program existence separate from contacts."""

from .build import build_program_registry
from .model import (
    CONTACT_READINESS_VALUES,
    PROGRAM_STATUS_VALUES,
    SUPPORTED_CANONICAL_LEVELS,
    FootballProgram,
)

__all__ = [
    "FootballProgram",
    "PROGRAM_STATUS_VALUES",
    "CONTACT_READINESS_VALUES",
    "SUPPORTED_CANONICAL_LEVELS",
    "build_program_registry",
]
