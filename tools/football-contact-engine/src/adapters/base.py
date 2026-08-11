"""Base adapter interface."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..types import AdapterResult


class BaseAdapter(ABC):
    name: str = "base_adapter"

    @abstractmethod
    def discover(
        self,
        source: dict[str, str],
        *,
        delay: float = 0,
        render_js: bool = False,
        max_items: int = 50,
    ) -> AdapterResult:
        ...
