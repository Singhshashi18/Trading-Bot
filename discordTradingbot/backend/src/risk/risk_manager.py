import hashlib
import time
from decimal import Decimal, ROUND_FLOOR
from enum import StrEnum
from src.config import Settings
from src.models.schemas import TradeSignal, Position


class BotState(StrEnum):
    RUNNING = 'RUNNING'
    PAUSED = 'PAUSED'
    PAUSED_CIRCUIT_BREAKER = 'PAUSED_CIRCUIT_BREAKER'
    EMERGENCY_STOP = 'EMERGENCY_STOP'
    RECONCILIATION_REQUIRED = 'RECONCILIATION_REQUIRED'


class RiskManager:
    def __init__(self, settings=None, clock=time.monotonic):
        self.settings = settings or Settings()
        self.state = BotState.RUNNING
        self.manual_pause = False
        self._clock = clock
        self._seen = {}

    def update_pnl(self, realized, unrealized):
        if self.state == BotState.EMERGENCY_STOP:
            return self.state
        pnl = Decimal(realized) + Decimal(unrealized)
        if pnl <= -self.settings.daily_loss_limit:
            self.state = BotState.PAUSED_CIRCUIT_BREAKER
        elif (pnl >= getattr(self.settings, 'daily_profit_target', Decimal('1000'))
              and getattr(self.settings, 'profit_action', 'notify') == 'pause'
              and self.state == BotState.RUNNING):
            self.state = BotState.PAUSED
            self.manual_pause = True
        return self.state

    def set_paused(self, paused, reset_latch=False):
        if not paused and self.state == BotState.EMERGENCY_STOP:
            raise ValueError('Emergency stop cannot be cleared via API; restart after operator review')
        if not paused and self.state != BotState.PAUSED:
            if reset_latch or self.state == BotState.RECONCILIATION_REQUIRED:
                self.state = BotState.RUNNING
                self.manual_pause = False
                return
            raise ValueError('Only a manual pause may be resumed; investigate latched stops')
        if self.state in (BotState.RUNNING, BotState.PAUSED):
            self.state = BotState.PAUSED if paused else BotState.RUNNING
            self.manual_pause = paused

    @staticmethod
    def levels(fill, stop_loss=Decimal('.15')):
        fill = Decimal(fill)
        return {'stop': fill * (1 - stop_loss), 'target1': fill * Decimal('1.10'), 'target2': fill * Decimal('1.20')}

    @staticmethod
    def fingerprint(signal: TradeSignal):
        content = '|'.join([signal.action, signal.contract.key if signal.contract else '', str(signal.limit_price.normalize()) if signal.limit_price else '', signal.raw_text.strip()])
        return hashlib.sha256(content.encode()).hexdigest()

    @staticmethod
    def contract_entry_fingerprint(signal: TradeSignal):
        """Dedup key for same-contract ENTRY/RELOAD regardless of wording variants."""
        key = signal.contract.key if signal.contract else ''
        price = str(signal.limit_price.normalize()) if signal.limit_price else ''
        return hashlib.sha256(f'{signal.action}|{key}|{price}'.encode()).hexdigest()

    def remember(self, signal):
        now = self._clock()
        self._seen[self.fingerprint(signal)] = now
        self._seen[self.contract_entry_fingerprint(signal)] = now

    def size_entry(self, signal: TradeSignal, ask: Decimal, cash: Decimal, positions: list[Position], realized=Decimal(0), pending_exposure=Decimal(0), pending_count=0):
        self.update_pnl(realized, sum((p.unrealized_pnl for p in positions), Decimal(0)))
        if self.state != BotState.RUNNING:
            raise ValueError(f'Entries blocked: {self.state}')
        now = self._clock()
        self._seen = {key: stamp for key, stamp in self._seen.items() if stamp > now - 300}
        if self.fingerprint(signal) in self._seen or self.contract_entry_fingerprint(signal) in self._seen:
            raise ValueError('Duplicate signal within 300 seconds')
        if len(positions) + pending_count >= self.settings.max_positions:
            raise ValueError('Maximum concurrent positions reached')
        if signal.contract is None or signal.limit_price is None or ask <= 0:
            raise ValueError('Entry lacks executable contract or price')
        # Do not chase a runaway ask above the alert — that is a misleading buy.
        slippage = Decimal(getattr(self.settings, 'entry_slippage', Decimal('0.10')) or Decimal('0.10'))
        if ask > signal.limit_price * (1 + slippage):
            raise ValueError(f'Ask {ask} exceeds alert {signal.limit_price} by more than {slippage:.0%} slippage')
        # Existing exposure and pending buys count toward the same contract cap.
        exposure = sum((max(p.average_price, p.mark) * p.quantity * 100 for p in positions if p.contract.key == signal.contract.key), Decimal(0))
        remaining = self.settings.max_position - exposure - pending_exposure
        price = max(Decimal(ask), signal.limit_price)
        budget = min(remaining, cash)
        if budget <= 0:
            raise ValueError('Insufficient position budget or cash')
        quantity = int((budget / (price * 100)).to_integral_value(rounding=ROUND_FLOOR))
        if quantity < 1:
            raise ValueError('Insufficient position budget or cash')
        planned_loss = quantity * price * self.settings.stop_loss * 100
        current_pnl = Decimal(realized) + sum((p.unrealized_pnl for p in positions), Decimal(0))
        if planned_loss > self.settings.daily_loss_limit + current_pnl:
            raise ValueError('Planned stop loss exceeds remaining daily loss budget')
        return quantity
