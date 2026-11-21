from decimal import Decimal
from typing import Literal
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    initial_balance: Decimal = Field(default=Decimal('25000'), gt=0)
    max_position: Decimal = Field(default=Decimal('5000'), gt=0, le=5000)
    stop_loss: Decimal = Field(default=Decimal('0.15'), gt=0, le=Decimal('0.15'))
    daily_loss_limit: Decimal = Field(default=Decimal('1000'), gt=0, le=1000)
    max_positions: int = Field(default=4, gt=0, le=4)
    max_spread: Decimal = Field(default=Decimal('0.20'), gt=0, le=1)
    max_quote_age: int = Field(default=30, gt=0, le=300)
    webull_paper_max_quote_age: int = Field(default=86400, gt=0, le=604800)
    database_url: str = 'sqlite+aiosqlite:///./trading.db'
    active_broker: Literal['paper', 'webull', 'schwab'] = 'paper'
    webull_paper_trading: bool = True
    live_trading_enabled: bool = False
    api_token: SecretStr = SecretStr('')
    openai_api_key: SecretStr = SecretStr('')
    webull_app_key: SecretStr = SecretStr('')
    webull_app_secret: SecretStr = SecretStr('')
    webull_account_id: str = ''
    schwab_app_key: SecretStr = SecretStr('')
    schwab_app_secret: SecretStr = SecretStr('')
    schwab_account_hash: str = ''
    schwab_access_token: SecretStr = SecretStr('')
    schwab_refresh_token: SecretStr = SecretStr('')
    schwab_redirect_uri: str = 'https://127.0.0.1/callback'
    discord_log_webhook_url: SecretStr = SecretStr('')
    webull_access_token: SecretStr = SecretStr('')
    webull_signature_algorithm: Literal['HMAC-SHA256', 'HMAC-SHA1'] = 'HMAC-SHA256'
    discord_bot_token: SecretStr = SecretStr('')
    pause_on_start: bool = False
    discord_user_token: SecretStr = SecretStr('')
    discord_alert_channel_id: str = ''
    scrape_interval_seconds: int = Field(default=15, gt=2, le=300)
    max_alert_age_seconds: int = Field(default=3600, gt=10, le=86400)
    daily_profit_target: Decimal = Field(default=Decimal('1000'), gt=0, le=5000)
    profit_action: Literal['notify', 'pause'] = 'notify'
    trailing_stop: Decimal = Field(default=Decimal('0'), ge=0, le=Decimal('0.15'))
    trim_fraction: Decimal = Field(default=Decimal('0.50'), gt=0, le=1)
    order_timeout_seconds: int = Field(default=300, ge=30, le=3600)
    block_0dte: bool = False
    entry_slippage: Decimal = Field(default=Decimal('0.10'), ge=0, le=Decimal('0.15'))
    flatten_before_close_et: str = ''  # HH:MM Eastern, empty disables

    def effective_max_quote_age(self) -> int:
        if self.active_broker == 'paper' or (self.active_broker == 'webull' and self.webull_paper_trading):
            return self.webull_paper_max_quote_age
        return self.max_quote_age
