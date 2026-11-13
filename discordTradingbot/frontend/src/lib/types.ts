export type Contract = {symbol: string; strike: string; expiry: string; contract_type: 'CALL' | 'PUT'};
export type Position = {key: string; contract: Contract; quantity: number; average_price: string; mark: string; stop_price: string; unrealized_pnl: string; stage: number};
export type Status = {state: string; active_broker: string; paper: boolean; balance: string; equity: string; daily_pnl: string; open_positions: number; daily_loss_limit: string; daily_target: string};
export type Trade = {id: string; contract_key: string; side: string; quantity: number; price: string; pnl: string; fee: string; created_at: string};
export type TradingEvent = {event: string; payload: unknown; timestamp?: string};
export type RiskConfig = {max_position: number | string; stop_loss: number | string; daily_loss_limit: number | string; max_positions: number};
export const money = (value: string | number) => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(Number(value));
