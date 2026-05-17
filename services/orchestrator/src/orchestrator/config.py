"""Orchestrator configuration — loaded from env. Model provider defaults to 'none' in Phase 1."""
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SAAT72_", env_file=".env", extra="ignore")

    model_provider: str = Field(default="none", description="Model backend: 'none' | 'fake_canned' | 'mlx_gemma'")
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    data_root: str = Field(default="../../data", description="Path to 72saat/data relative to service")
    log_level: str = Field(default="INFO")
    # mlx_gemma provider config — overrideable via SAAT72_MLX_MODEL_PATH / SAAT72_MLX_MAX_TOKENS.
    # Defaults to the upstream stock bf16 base; point at a converted local MLX model for fine-tuned
    # inference. 512 floor: <=256 truncates ~86% of Turkish state outputs.
    mlx_model_path: str = Field(default="mlx-community/gemma-4-e4b-it-bf16")
    mlx_max_tokens: int = Field(default=512)


settings = Settings()
