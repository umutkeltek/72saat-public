"""10-tool closed set (AI_PIPELINE.md:167–182). Every tool is either pure or
has explicit, local-only side effects (IndexedDB on the client). The orchestrator
executes read-only tools server-side using data/ as the source.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

ToolHandler = Callable[[dict[str, Any]], dict[str, Any]]


@dataclass(frozen=True)
class ToolSpec:
    name: str
    summary: str
    handler: ToolHandler
    reads_data: bool
    mutates_client_state: bool = False
