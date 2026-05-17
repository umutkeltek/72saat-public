"""Tool router — Phase 1 exposes only metadata.
The 10-tool closed set from docs/AI_PIPELINE.md is enumerated here so the PWA can
introspect what's available. Actual tool execution happens on the client (TS domain kernel)."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/tools", tags=["tools"])


class ToolDescriptor(BaseModel):
    name: str
    summary: str
    phase_1_implemented: bool
    side_effects: str = "none"


TOOL_VOCABULARY: list[ToolDescriptor] = [
    ToolDescriptor(
        name="fetch_guidance_cards",
        summary="Retrieve source-attributed guidance cards filtered by language/phase.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="compute_kit_gaps",
        summary="Audit household emergency kit against AFAD recommended list.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="build_family_plan",
        summary="Generate structured household plan document.",
        phase_1_implemented=True,
        side_effects="local_store_write",
    ),
    ToolDescriptor(
        name="build_action_card",
        summary="Compose a 3–5 step action card from context + selected sources.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="build_status_packet",
        summary="Create immutable household status packet snapshot.",
        phase_1_implemented=True,
        side_effects="local_store_write",
    ),
    ToolDescriptor(
        name="update_status_packet",
        summary="Append new version of a status packet; previous versions kept immutable.",
        phase_1_implemented=True,
        side_effects="local_store_write",
    ),
    ToolDescriptor(
        name="prioritize_household_packet",
        summary="Deterministic triage scoring. Coordinator queue ranker.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="get_cached_assembly_info",
        summary="Surface pre-saved assembly area from household profile.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="escalate_out_of_scope",
        summary="Refuse + redirect when request is outside 72Saat scope.",
        phase_1_implemented=True,
    ),
    ToolDescriptor(
        name="show_static_fallback",
        summary="Tier-0 source-backed card, model-free.",
        phase_1_implemented=True,
    ),
]


@router.get("/", response_model=list[ToolDescriptor])
def list_tools() -> list[ToolDescriptor]:
    return TOOL_VOCABULARY
