import type {ReactElement} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import AlertsPage from '../app/alerts/page';
import OrdersPage from '../app/orders/page';
import HistoryPage from '../app/history/page';
import PositionsPage from '../app/positions/page';
import {UiPrefsProvider} from '../context/UiPrefsContext';
import ToastHost from './ui/ToastHost';
const response = (items: unknown[], total = items.length, offset = 0, snapshot: string | null = '2026-11-13T00:00:00Z') => ({ok:true,status:200,json:async()=>({items,total,offset,limit:20,snapshot})});
const alert = (id: string) => ({id, raw_text:`Captured ${id}`, channel_id:'123',status:'Rejected',timestamp:'2026-11-13T00:00:00Z'});
const renderWithPrefs = (ui: ReactElement) => render(<UiPrefsProvider>{ui}<ToastHost /></UiPrefsProvider>);
afterEach(() => {cleanup();vi.unstubAllGlobals();});

describe('bounded monitoring pages', () => {
  it('removes simulator and requests next page with a stable snapshot, then resets on filter', async () => {
    const fetcher = vi.fn(async (url: string) => {
      const q = new URL(url,'http://localhost').searchParams;
      return q.get('status') === 'Ignored' ? response([],0) : q.get('offset') === '20' ? response([alert('page-two')],21,20) : response([alert('page-one')],21);
    });
    vi.stubGlobal('fetch',fetcher);renderWithPrefs(<AlertsPage/>);
    await screen.findByText('Captured page-one');
    expect(screen.queryByText(/simulator|tester/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Previous'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Next'}));
    await screen.findByText('Captured page-two');
    const query = new URL(fetcher.mock.calls.at(-1)![0],'http://localhost').searchParams;
    expect(query.get('offset')).toBe('20');expect(query.get('limit')).toBe('20');expect(query.get('snapshot')).toBeTruthy();
    expect(screen.queryByText('Captured page-one')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Ignored'}));
    await screen.findByText('No ignored alerts');
    const filtered = new URL(fetcher.mock.calls.at(-1)![0],'http://localhost').searchParams;
    expect(filtered.get('offset')).toBe('0');expect(filtered.has('snapshot')).toBe(false);
  });

  it('does not resurrect a stale request after a filter change', async () => {
    let resolveOld!: (result: ReturnType<typeof response>) => void;
    const old = new Promise<ReturnType<typeof response>>(resolve => {resolveOld=resolve;});
    vi.stubGlobal('fetch',vi.fn((url:string) => url.includes('status=All') ? old : Promise.resolve(response([alert('new-filter')]))));
    renderWithPrefs(<AlertsPage/>);fireEvent.click(screen.getByRole('button',{name:'Rejected'}));
    await screen.findByText('Captured new-filter');resolveOld(response([alert('stale')]));
    await waitFor(()=>expect(screen.queryByText('Captured stale')).not.toBeInTheDocument());
  });

  it.each([['orders',OrdersPage],['history',HistoryPage],['positions',PositionsPage]] as const)('shows empty real %s without sample rows',async (_,Component)=>{
    vi.stubGlobal('fetch',vi.fn(async()=>response([])));renderWithPrefs(<Component/>);
    await waitFor(()=>expect(screen.getByText(/0 records/)).toBeInTheDocument());
    expect(screen.queryByText(/GOOGL 280C|NVDA 190P|SPY 740C/)).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Next'})).toBeDisabled();
  });

  it('shows queued records returned by the Ordered server filter', async () => {
    const queued = {...alert('queued'), status: 'Queued'};
    vi.stubGlobal('fetch', vi.fn(async () => response([queued])));
    renderWithPrefs(<AlertsPage/>);
    fireEvent.click(screen.getByRole('button', {name: 'Ordered'}));
    expect(await screen.findByText('Captured queued')).toBeInTheDocument();
  });

  it('shows request failures explicitly and allows refresh',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce({ok:false,status:503}).mockResolvedValue(response([]));
    vi.stubGlobal('fetch',fetcher);renderWithPrefs(<AlertsPage/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 503');
    fireEvent.click(screen.getByRole('button',{name:'Refresh'}));
    await waitFor(()=>expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('sends real position contract and does not hide failed closes',async()=>{
    const contract={symbol:'SPY',strike:'600',expiry:'2027-12-17',contract_type:'CALL'};
    const position={key:'real-position',contract,quantity:2,average_price:'2',mark:'2.1',stop_price:'1.7',unrealized_pnl:'20',stage:0};
    const fetcher=vi.fn(async(_:string,options?:RequestInit)=>options?.method==='POST' ? {ok:false,status:409} : response([position]));
    vi.stubGlobal('fetch',fetcher);renderWithPrefs(<PositionsPage/>);
    await screen.findByText(/SPY 600C/);fireEvent.click(screen.getByRole('button',{name:'Close / delete position'}));
    fireEvent.click(await screen.findByRole('button',{name:'Close all'}));
    expect(await screen.findByText(/Instruction failed/)).toBeInTheDocument();
    expect(screen.getAllByText(/SPY 600C/).length).toBeGreaterThan(0);
    const call=fetcher.mock.calls.find(([,options])=>options?.method==='POST')!;
    expect(JSON.parse(String(call[1]?.body))).toMatchObject({contract,action:'ALL_OUT'});
  });
});
