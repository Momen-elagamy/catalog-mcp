from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables or a .env file."""

    app_name: str = "Catalog MCP"
    database_url: str = "sqlite:///./catalog.db"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    # Twelve hours. A stolen token used to be good for a whole day; the account's
    # token_version is what actually ends a session early.
    access_token_minutes: int = 60 * 12
    # The API map (/docs, /openapi.json). Off unless a deployment asks for it.
    api_docs: bool = False
    # Sign-in, sign-up and the public write endpoints have a budget per address.
    # The test suite turns it off and proves it works in one dedicated test.
    rate_limit_enabled: bool = True
    demo_email: str = "demo@catalog.dev"
    demo_password: str = "demo1234"
    # Any origin may call the API only when this is "*"; the default is the
    # deployment's own address, so a foreign page cannot read its answers.
    cors_origins: str = "https://catalog-mcp-xi.vercel.app"
    celery_broker_url: str = ""
    celery_result_backend: str = ""
    celery_eager: bool = False
    # Serverless mode: no worker, no broker, no WebSocket. The API still serves
    # everything; the dashboard polls instead of holding a socket.
    realtime: bool = True
    inline_tasks: bool = False
    auto_seed: bool = True

    # Accounts. Codes go out through one adapter chosen by otp_provider, so the
    # auth flow never depends on a single vendor.
    otp_provider: str = "console"  # console | resend | smtp
    otp_from_email: str = "Catalog MCP <no-reply@catalog.local>"
    otp_ttl_minutes: int = 10
    # Never return one-time codes in an API response unless a developer turns
    # this on locally. A code in the response would let anyone finish a sign-up
    # or reset a password for an address they do not own.
    otp_debug: bool = False
    resend_api_key: str = ""
    # Transactional mail: the same provider list as the codes, plus Brevo.
    # Empty means "whatever OTP_PROVIDER says".
    mail_provider: str = ""  # console | resend | smtp | brevo
    mail_from_email: str = ""
    mail_from_name: str = ""
    brevo_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    # Google sign-in switches on when both of these exist.
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""
    # The three endpoints, so the flow can be run end to end against a stub in
    # tests. They are never set in production, where the real Google answers.
    google_auth_url: str = "https://accounts.google.com/o/oauth2/v2/auth"
    google_token_url: str = "https://oauth2.googleapis.com/token"
    google_userinfo_url: str = "https://www.googleapis.com/oauth2/v3/userinfo"
    # This address becomes the admin account when it signs up or logs in.
    admin_email: str = ""

    # Question labelling. A free AI Studio key is enough: it names the product
    # behind an unanswerable question so the dashboard can group the different
    # ways people ask about it. With no key the dashboard groups on the
    # normalised text and the glossary instead, and nothing else changes.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_url: str = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    gemini_timeout: float = 8.0
    gemini_min_confidence: float = 0.5

    # WhatsApp. With the console provider the flow runs end to end without a Meta
    # app; the Cloud API takes over once a token and a business number exist.
    whatsapp_provider: str = "console"  # console | cloud
    whatsapp_token: str = ""
    whatsapp_phone_id: str = ""
    whatsapp_verify_token: str = "catalog-mcp-verify"
    # The Meta app secret. Every webhook call is signed with it; without the
    # secret anyone who learns the webhook URL could place orders in a shop.
    whatsapp_app_secret: str = ""
    # The approved template used for business-initiated messages (order updates).
    whatsapp_template_order: str = ""

    # Delivery. manual means the shop types its own tracking number.
    shipping_provider: str = "manual"  # manual | bosta
    bosta_api_key: str = ""

    # Card payments. manual means cash on delivery only; paymob switches cards on.
    payment_provider: str = "manual"  # manual | paymob
    # The provider's base URL, so the whole card path runs against a stub.
    paymob_base_url: str = "https://accept.paymob.com/api"
    paymob_api_key: str = ""
    paymob_integration_id: str = ""
    paymob_iframe_id: str = ""
    paymob_hmac_secret: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def broker_url(self) -> str:
        return self.celery_broker_url or self.redis_url

    @property
    def result_backend(self) -> str:
        return self.celery_result_backend or self.redis_url


@lru_cache
def get_settings() -> Settings:
    return Settings()


def email_delivery_ready() -> bool:
    """True only when a real sender is configured and can carry a code.

    The console provider writes the code to the server log, which no customer
    can read, so it does not count as delivery.
    """
    settings = get_settings()
    provider = (settings.otp_provider or "console").lower()
    if provider == "resend":
        return bool(settings.resend_api_key and settings.otp_from_email)
    if provider == "smtp":
        return bool(settings.smtp_host and settings.smtp_port)
    return False
