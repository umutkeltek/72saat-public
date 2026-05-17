"""72Saat orchestrator — FastAPI policy gate + tool router + model interface stub.

Phase 1: model provider is always 'none'. All routes fall back to deterministic tools
that either call `packages/domain` via the PWA client or return canned structured output.
"""

__version__ = "0.1.0"
