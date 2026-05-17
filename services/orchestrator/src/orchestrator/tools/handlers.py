"""Deterministic handlers for the 10-tool closed set.

Phase 1 implemented these on the PWA client (packages/domain). Phase 2 adds a
server-side mirror so the Python orchestrator can run the full agent loop when
the model is delegating tool calls through FastAPI.

Contract: each handler takes a plain dict input and returns a plain dict output.
Input/output shapes mirror the Zod contracts (snake_case, no camelCase leak).
"""
from __future__ import annotations

from typing import Any

from . import ToolSpec
from .data_loader import list_guidance_cards, load_json


# ---- Individual tool implementations --------------------------------------


def _fetch_guidance_cards(args: dict[str, Any]) -> dict[str, Any]:
    query: str = args.get("query", "")
    language: str = args.get("language", "tr")
    phase: str | None = args.get("phase")
    all_ids = list_guidance_cards()
    matched: list[dict[str, Any]] = []
    for card_id in all_ids:
        try:
            card = load_json(f"guidance/cards/{card_id}.json")
        except Exception:
            continue
        if phase and card.get("phase") != phase:
            continue
        if query:
            title_bag = " ".join(card.get("title", {}).values()).lower()
            if query.lower() not in title_bag and query.lower() not in card_id:
                continue
        matched.append({"id": card_id, "language": language, "card": card})
    return {"count": len(matched), "cards": matched}


def _compute_kit_gaps(args: dict[str, Any]) -> dict[str, Any]:
    inventory: list[dict[str, Any]] = args.get("inventory", [])
    present = {it.get("item") for it in inventory if it.get("present")}
    afad_recommended = [
        "water_per_person_per_day",
        "non_perishable_food_3days",
        "first_aid_kit",
        "flashlight_with_batteries",
        "whistle",
        "dust_mask",
        "sanitation_supplies",
        "wrench_pliers",
        "blanket",
        "cell_phone_charger_backup",
        "documents_copies",
    ]
    missing = [x for x in afad_recommended if x not in present]
    return {"missing": missing, "covered": sorted(present), "source": "afad_guidance"}


def _build_family_plan(args: dict[str, Any]) -> dict[str, Any]:
    profile = args.get("household_profile", {})
    return {
        "plan_id": f"plan-{profile.get('household_code', 'unknown')}",
        "household_code": profile.get("household_code"),
        "members_count": len(profile.get("members", [])),
        "assembly_cached": profile.get("assembly_area_cache") is not None,
        "exit_routes": profile.get("exit_routes", []),
        "warnings": [
            "Plan bir yedek, gerçek durumda doğrudan gözlem her zaman önce gelir."
            if profile.get("preferred_language", "tr") == "tr"
            else "This plan is a backup — direct observation always wins in a real event.",
        ],
    }


def _build_action_card(args: dict[str, Any]) -> dict[str, Any]:
    """Server-side `build_action_card` delegates: it returns a descriptor pointing
    to the client's packages/domain implementation. This tool exists so the model
    can *choose* to call it; the PWA performs the actual deterministic composition
    using the selected guidance card + context."""
    context = args.get("context", {})
    sources = args.get("selected_sources", [])
    return {
        "delegate_to": "client:@72saat/domain#buildDeterministicActionCard",
        "context_shape_ok": bool(context.get("phase")),
        "sources_count": len(sources),
    }


def _build_status_packet(args: dict[str, Any]) -> dict[str, Any]:
    return {"delegate_to": "client:@72saat/domain#buildStatusPacket", "server_side": False}


def _update_status_packet(args: dict[str, Any]) -> dict[str, Any]:
    prev = args.get("previous_packet", {})
    new_version = int(prev.get("version", 0)) + 1
    return {
        "delegate_to": "client:@72saat/domain#buildStatusPacket",
        "new_version": new_version,
        "packet_id_hint": prev.get("packet_id"),
    }


def _prioritize_household_packet(args: dict[str, Any]) -> dict[str, Any]:
    return {"delegate_to": "client:@72saat/domain#prioritizePacket", "server_side": False}


def _get_cached_assembly_info(args: dict[str, Any]) -> dict[str, Any]:
    profile = args.get("household_profile", {})
    cache = profile.get("assembly_area_cache")
    if cache is None:
        return {
            "available": False,
            "message": "Toplanma alanı kaydedilmemiş. Prepare modunda ekleyin."
            if profile.get("preferred_language", "tr") == "tr"
            else "Assembly area not cached. Add it in Prepare mode.",
        }
    return {"available": True, "cache": cache}


def _escalate_out_of_scope(args: dict[str, Any]) -> dict[str, Any]:
    lang = args.get("language", "tr")
    return {
        "refusal": True,
        "message": (
            "Bu istek 72Saat kapsamı dışında. Acil durumda 112'yi arayın; "
            "resmi yönlendirme için AFAD ve AKOM kanallarını takip edin."
            if lang == "tr"
            else "This request is outside 72Saat scope. Call 112 in emergencies; "
            "follow official AFAD/AKOM channels for real-time guidance."
        ),
    }


def _show_static_fallback(args: dict[str, Any]) -> dict[str, Any]:
    phase = args.get("phase", "prepare")
    lang = args.get("language", "tr")
    default_card = {
        "during_shaking": "shaking_indoors",
        "first_10_minutes": "shaking_indoors",
        "aftershock_update": "aftershock_no_reentry",
        "prepare": "assembly_area_preparation",
    }.get(phase, "assembly_area_preparation")
    try:
        card = load_json(f"guidance/cards/{default_card}.json")
    except Exception:
        return {"available": False, "card_id": default_card}
    return {"available": True, "card_id": default_card, "card": card, "language": lang}


# ---- Registry -------------------------------------------------------------


TOOL_REGISTRY: dict[str, ToolSpec] = {
    spec.name: spec
    for spec in [
        ToolSpec("fetch_guidance_cards", "Retrieve guidance cards filtered by language/phase.", _fetch_guidance_cards, reads_data=True),
        ToolSpec("compute_kit_gaps", "Audit household kit against AFAD recommended list.", _compute_kit_gaps, reads_data=False),
        ToolSpec("build_family_plan", "Generate structured household plan document.", _build_family_plan, reads_data=False, mutates_client_state=True),
        ToolSpec("build_action_card", "Delegate: client composes action card via domain kernel.", _build_action_card, reads_data=False),
        ToolSpec("build_status_packet", "Delegate: client creates immutable packet via domain kernel.", _build_status_packet, reads_data=False, mutates_client_state=True),
        ToolSpec("update_status_packet", "Delegate: client versions packet via domain kernel.", _update_status_packet, reads_data=False, mutates_client_state=True),
        ToolSpec("prioritize_household_packet", "Delegate: deterministic triage scoring.", _prioritize_household_packet, reads_data=False),
        ToolSpec("get_cached_assembly_info", "Surface pre-saved assembly area from profile.", _get_cached_assembly_info, reads_data=False),
        ToolSpec("escalate_out_of_scope", "Refuse + redirect when request is outside scope.", _escalate_out_of_scope, reads_data=False),
        ToolSpec("show_static_fallback", "Tier-0 source-backed card, model-free.", _show_static_fallback, reads_data=True),
    ]
}


def call_tool(name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name not in TOOL_REGISTRY:
        raise ValueError(f"unknown tool: {name}")
    return TOOL_REGISTRY[name].handler(args)
