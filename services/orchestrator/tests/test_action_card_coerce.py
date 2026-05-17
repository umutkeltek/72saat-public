from __future__ import annotations

from orchestrator.policy.action_card_coerce import coerce_action_card_steps


def test_steps_array_dict_becomes_action_card_list() -> None:
    out = coerce_action_card_steps(
        {
            "focus": "evacuation",
            "steps": [
                "Move away from windows.",
                "Take the emergency bag if it is within reach.",
            ],
        }
    )

    assert out == [
        "Move away from windows.",
        "Take the emergency bag if it is within reach.",
    ]


def test_numbered_step_keys_keep_order() -> None:
    out = coerce_action_card_steps(
        {
            "step_2": "Text the building coordinator.",
            "step_1": "Check injuries first.",
            "step_10": "Update the packet when signal returns.",
        }
    )

    assert out == [
        "Check injuries first.",
        "Text the building coordinator.",
        "Update the packet when signal returns.",
    ]


def test_primary_and_secondary_action_keys_are_joined() -> None:
    out = coerce_action_card_steps(
        {
            "primary_action": "Move away from the shoreline.",
            "secondary_actions": [
                "Keep the coordinator queue on SMS.",
                "Wait for official tsunami guidance before returning.",
            ],
        }
    )

    assert out == [
        "Move away from the shoreline.",
        "Keep the coordinator queue on SMS.",
        "Wait for official tsunami guidance before returning.",
    ]


def test_immediate_actions_and_next_steps_are_joined() -> None:
    out = coerce_action_card_steps(
        {
            "immediate_actions": ["Rank injury and gas-smell packets first."],
            "next_steps": [
                "Use infant and lone-older-adult flags as tie breakers.",
                "Send one short SMS update to each household.",
            ],
            "contact_info": "Call 112 for immediate danger.",
        }
    )

    assert out == [
        "Rank injury and gas-smell packets first.",
        "Use infant and lone-older-adult flags as tie breakers.",
        "Send one short SMS update to each household.",
    ]


def test_plain_lists_and_strings_still_work() -> None:
    assert coerce_action_card_steps([" A ", "", "B"]) == ["A", "B"]
    assert coerce_action_card_steps("One short step") == ["One short step"]


def test_action_card_limit_stays_five_steps() -> None:
    out = coerce_action_card_steps({"steps": [f"step {i}" for i in range(1, 8)]})

    assert out == ["step 1", "step 2", "step 3", "step 4", "step 5"]
