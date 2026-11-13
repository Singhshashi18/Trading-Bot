import {render, screen, fireEvent, cleanup} from '@testing-library/react';
import {afterEach, describe, it, expect, vi} from 'vitest';
import EmergencyKillSwitchModal from './EmergencyKillSwitchModal';
import MetricCards from './MetricCards';
import ActivePositionsTable from './ActivePositionsTable';
afterEach(cleanup);
describe('trading cockpit controls', () => {
  it('requires deliberate typed confirmation before liquidation', () => {
    const confirm = vi.fn(async () => {});
    render(<EmergencyKillSwitchModal busy={false} onClose={() => {}} onConfirm={confirm}/>);
    const button = screen.getByRole('button', {name: 'Confirm emergency stop'});
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Type LIQUIDATE to continue'), {target: {value: 'LIQUIDATE'}});
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
  it('does not invent account metrics before connection', () => {
    render(<MetricCards status={null}/>);
    expect(screen.queryByText('$25,000.00')).not.toBeInTheDocument();
  });
  it('sends the selected position and action', () => {
    const action = vi.fn();
    const position = {key: 'SPY', contract: {symbol: 'SPY', strike: '600', expiry: '2026-11-06', contract_type: 'CALL' as const}, quantity: 10, average_price: '2', mark: '2.2', stop_price: '1.7', unrealized_pnl: '200', stage: 0};
    render(<ActivePositionsTable positions={[position]} busy={false} onAction={action}/>);
    fireEvent.click(screen.getByRole('button', {name: 'Trim 50% SPY'}));
    expect(action).toHaveBeenCalledWith(position, 'TRIM');
  });
});
