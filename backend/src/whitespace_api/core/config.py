"""All runtime settings, read from environment variables (or a .env file).

Every deploy target (local Docker, Azure Container Apps, anything else) differs
only in these values, never in code.
"""

from __future__ import annotations

import os
import re
from collections.abc import Mapping
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Literal

from dotenv import dotenv_values
from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic.fields import FieldInfo
from pydantic_settings import (
    BaseSettings,
    DotEnvSettingsSource,
    NoDecode,
    PydanticBaseSettingsSource,
    SettingsConfigDict,
)

LLMProvider = Literal["gemini", "groq", "ollama"]

# Field -> variable prefix. GOOGLE_API_KEY, GOOGLE_API_KEY_1, GOOGLE_API_KEY_2, ... all count.
KEY_POOLS = {"google_api_keys": "GOOGLE_API_KEY", "groq_api_keys": "GROQ_API_KEY"}


def collect_numbered(values: Mapping[str, str | None], prefix: str) -> list[str]:
    """`PREFIX` then `PREFIX_1`, `PREFIX_2`, ... in numeric order; blanks and repeats dropped."""
    pattern = re.compile(rf"^{prefix}(?:_(\d+))?$")
    found = sorted(
        (int(m.group(1) or 0), value.strip())
        for name, value in values.items()
        if (m := pattern.match(name)) and value and value.strip()
    )
    return list(dict.fromkeys(value for _, value in found))


class NumberedKeysSource(PydanticBaseSettingsSource):
    """Collects numbered API keys (from .env files and the environment) into lists."""

    def __init__(self, settings_cls: type[BaseSettings], dotenv: DotEnvSettingsSource) -> None:
        super().__init__(settings_cls)
        files = dotenv.env_file
        self._files = [] if files is None else [files] if isinstance(files, str | Path) else files

    def get_field_value(self, field: FieldInfo, field_name: str) -> tuple[Any, str, bool]:
        return None, field_name, False  # values come from __call__

    def __call__(self) -> dict[str, Any]:
        values: dict[str, str | None] = {}
        for file in self._files:  # later files and the environment take precedence
            if Path(file).is_file():
                values.update(dotenv_values(file))
        values.update(os.environ)
        return {
            field: keys
            for field, prefix in KEY_POOLS.items()
            if (keys := collect_numbered(values, prefix))
        }


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- app ---
    app_env: Literal["local", "test", "staging", "production"] = "local"
    log_level: str = "INFO"
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000"]
    )

    # --- database ---
    database_url: str = "postgresql+asyncpg://whitespace:whitespace@localhost:5432/whitespace"

    # --- auth ---
    # Signs access tokens. Generate one with: openssl rand -hex 32
    jwt_secret: SecretStr = SecretStr("local-dev-secret-change-me-local-dev-secret")
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    # True whenever the site is served over HTTPS (always outside local).
    cookie_secure: bool = False
    # Proxies in front of the API that each append the caller's address to
    # X-Forwarded-For. Local: 1 (our Next server). Behind a hosting edge that also
    # appends (e.g. SnapDeploy): 2. Entries left of these are client-supplied and ignored.
    trusted_proxy_hops: int = Field(default=1, ge=1, le=5)
    # Public address of the web app. Google redirects back here, and the
    # web app forwards /api/* to this API, so cookies stay first-party.
    public_app_url: str = "http://localhost:3400"

    # --- Google sign-in (optional: the button hides itself when unset) ---
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None

    @property
    def google_enabled(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    # --- cache (optional until v1) ---
    redis_url: str | None = None

    # --- LLM ---
    # Two tiers: "main" writes briefs; "small" does cheap, narrow tasks (extraction).
    # Pinned versions, so behaviour never changes silently under an alias.
    llm_provider: LLMProvider = "gemini"
    # Measured (Nov 2026): 3.5 Flash-Lite with minimal thinking writes grounded summaries
    # in ~1 s with no thinking tokens; larger Flash models took 16-40 s and spent ~190+
    # thinking tokens that also ate into the output cap.
    llm_model: str = "gemini-3.5-flash-lite"
    llm_small_model: str = "gemini-3.5-flash-lite"
    llm_fallback_provider: LLMProvider | None = "groq"
    llm_fallback_model: str = "openai/gpt-oss-120b"
    llm_fallback_small_model: str = "openai/gpt-oss-20b"
    # Reasoning ("thinking") tokens are billed and count against the output cap.
    # Gemini 3 takes a level (minimal | low | medium | high); "minimal" ~ off.
    llm_thinking_level_main: str = "minimal"
    llm_thinking_level_small: str = "minimal"
    llm_timeout_seconds: float = Field(default=30, gt=0, description="Per LLM call")
    # One or many keys per provider (GOOGLE_API_KEY_1, _2, ...), used in rotation.
    google_api_keys: list[SecretStr] = Field(default_factory=list)
    groq_api_keys: list[SecretStr] = Field(default_factory=list)
    llm_keys_per_request: int = Field(
        default=2, ge=1, description="Keys of the main provider tried before falling back"
    )
    llm_key_rest_seconds: float = Field(
        default=60, gt=0, description="How long a rate-limited key sits out"
    )
    # Web research for briefs ("what's driving this").
    tavily_api_key: SecretStr | None = None
    # Monthly US imports (Census Bureau). EU monthly data (Eurostat) needs no key.
    census_api_key: SecretStr | None = None
    # Weekly Amazon best-seller lists via Apify (free plan, $5/month). Unset: lists hidden.
    apify_token: SecretStr | None = None
    bestsellers_max_run_usd: float = Field(
        default=0.90, gt=0, le=5, description="Cost cap per weekly run (5 runs fit in $5)"
    )
    # eBay demand (official Browse API, free: 5,000 calls a day). Unset: eBay hidden.
    ebay_client_id: SecretStr | None = None
    ebay_client_secret: SecretStr | None = None
    ebay_max_calls: int = Field(
        default=2500, ge=50, le=4500, description="API calls one weekly eBay run may make"
    )
    monthly_cache_days: int = Field(default=7, ge=1, description="Refresh monthly data after")
    # Import duties (WITS-TRAINS, UK Trade Tariff: free, no key) change a few times a year.
    tariff_cache_days: int = Field(default=30, ge=1, description="Refresh import duties after")

    # --- AI briefs and the guide ---
    brief_cache_days: int = Field(default=7, ge=1)
    brief_daily_limit: int = Field(default=20, ge=1, description="New briefs per user per day")
    chat_daily_limit: int = Field(default=40, ge=1, description="Guide messages per user per day")
    # Company leads (buyers / suppliers) change slowly; one search serves every user.
    leads_cache_days: int = Field(default=30, ge=1)
    leads_daily_limit: int = Field(default=10, ge=1, description="New lead searches per user/day")
    buyer_check_daily_limit: int = Field(default=30, ge=1, description="Buyer checks per user/day")
    hs_finder_daily_limit: int = Field(
        default=30, ge=1, description="HS code searches per user/day"
    )
    doc_check_daily_limit: int = Field(
        default=10, ge=1, description="PO / letter-of-credit documents read by AI per user/day"
    )
    intro_daily_limit: int = Field(
        default=30, ge=1, description="AI email actions (drafts, reading replies) per user/day"
    )
    # Import requirements per (product, market, exporter): rules change slowly.
    requirements_cache_days: int = Field(default=45, ge=1)
    requirements_daily_limit: int = Field(
        default=10, ge=1, description="New requirement checks per user per day"
    )
    # Ollama is for local development only, with a small model (see .env.example).
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"

    # --- email (password reset; alerts later) ---
    # Any SMTP account. Gmail: smtp.gmail.com:587 with an app password
    # (Google Account -> Security -> App passwords). Unset = no email is sent.
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: SecretStr | None = None
    mail_from_name: str = "Whitespace"
    reset_token_minutes: int = Field(default=30, ge=5, le=24 * 60)

    @property
    def email_enabled(self) -> bool:
        return bool(self.smtp_user and self.smtp_password)

    # --- usage analytics (first-party, no cookies) ---
    # Who can open /app/admin: comma-separated emails.
    admin_emails: Annotated[list[str], NoDecode] = Field(default_factory=list)
    analytics_keep_days: int = Field(default=400, ge=30, description="Older counts are pruned")
    visit_keep_days: int = Field(
        default=180, ge=7, description="Visit details (pages, time, origin) older than this go"
    )
    # DB-IP's free country database (CC BY 4.0); `make geoip` downloads it. Missing file:
    # visits are still recorded, just without a country.
    geoip_path: str = "data/geoip/country.mmdb"

    def is_admin(self, email: str) -> bool:
        return email.strip().lower() in {e.strip().lower() for e in self.admin_emails if e.strip()}

    # --- outreach pipeline and scheduled jobs ---
    pipeline_limit: int = Field(default=500, ge=10, description="Companies per user")
    # Runs reminders, the weekly digest and alerts inside the API process. Off in tests.
    scheduler_enabled: bool = True
    digest_weekday: int = Field(default=0, ge=0, le=6, description="0 = Monday (UTC)")
    digest_hour_utc: int = Field(default=6, ge=0, le=23)

    # --- watchlists and alerts ---
    watch_limit: int = Field(default=50, ge=1, description="Watched product-markets per user")
    # Off until an email account exists: while off, alerts are in-app only and the job
    # never reads an address. Turning it on alone still sends nothing (see notify/).
    alerts_email_enabled: bool = False

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        assert isinstance(dotenv_settings, DotEnvSettingsSource)
        numbered = NumberedKeysSource(settings_cls, dotenv_settings)
        return init_settings, env_settings, dotenv_settings, numbered, file_secret_settings

    @property
    def is_deployed(self) -> bool:
        return self.app_env in ("staging", "production")

    @model_validator(mode="after")
    def _deployed_needs_real_secrets(self) -> Settings:
        if self.is_deployed:
            secret = self.jwt_secret.get_secret_value()
            if len(secret) < 32 or secret.startswith("local-dev-secret"):
                raise ValueError("JWT_SECRET must be set to 32+ random characters")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true outside local development")
        return self

    @model_validator(mode="after")
    def _ollama_is_local_only(self) -> Settings:
        if self.is_deployed and "ollama" in (
            self.llm_provider,
            self.llm_fallback_provider,
        ):
            raise ValueError(
                "Ollama is for local development only; "
                "set LLM_PROVIDER/LLM_FALLBACK_PROVIDER to gemini or groq"
            )
        return self

    @field_validator("cors_origins", "admin_emails", mode="before")
    @classmethod
    def _split_csv(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("jwt_secret", mode="before")
    @classmethod
    def _blank_secret_means_default(cls, value: object) -> object:
        # An empty JWT_SECRET= line in .env falls back to the local-only default.
        if value in ("", None):
            return "local-dev-secret-change-me-local-dev-secret"
        return value

    @field_validator("database_url")
    @classmethod
    def _force_async_driver(cls, value: str) -> str:
        # Hosted providers (Neon, Azure) hand out plain postgres:// URLs written for libpq
        # (psql). asyncpg takes `ssl` instead of `sslmode` and has no `channel_binding`,
        # and rejects both as unknown arguments, so translate a pasted URL as-is.
        value = value.strip().strip("\"'")
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                value = "postgresql+asyncpg://" + value.removeprefix(prefix)
                break
        base, sep, query = value.partition("?")
        if not sep:
            return value
        params = []
        for pair in query.split("&"):
            key, _, val = pair.partition("=")
            if key == "channel_binding" or not key:
                continue
            params.append(f"ssl={val}" if key == "sslmode" else pair)
        return f"{base}?{'&'.join(params)}" if params else base

    @property
    def database_target(self) -> str:
        """Where the database URL points, for logs: never the user or password."""
        base, _, query = self.database_url.partition("?")
        host = base.rpartition("@")[2]
        return f"{host}{'?' + query if query else ''}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
