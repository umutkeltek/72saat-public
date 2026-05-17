# 72Saat — Deterministic Tools

Python tools that the model orchestrates but does NOT implement. The model selects; the tools execute.

## Tool Set

| Tool | Purpose |
|------|---------|
| `fetch_guidance_cards` | Fetch official relevant guidance cards from the local data pack |
| `compute_kit_gaps` | Compare emergency kit inventory vs household profile |
| `build_family_plan` | Render household preparedness summary |
| `build_action_card` | Create safe, phase-specific action steps with source references |
| `build_status_packet` | Generate immutable structured household packet |
| `update_status_packet` | Append a new packet version while preserving previous versions |
| `prioritize_household_packet` | Deterministic coordinator triage scoring |
| `get_cached_assembly_info` | Surface user-saved official assembly details |
| `escalate_out_of_scope` | Refuse and redirect requests outside the product boundary |
| `show_static_fallback` | Bypass model entirely, render official card |

## Design Rules
- No autonomous loops
- No multi-tool agent chains
- Each tool is deterministic given its inputs
- Tools validate inputs via Zod/Pydantic schemas
- Tools never call the model — the model calls tools

The active server-side mirror is registered in
[`../orchestrator/src/orchestrator/tools/handlers.py`](../orchestrator/src/orchestrator/tools/handlers.py).
