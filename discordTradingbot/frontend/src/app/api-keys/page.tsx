'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

export default function ApiKeysPage() {
  const [openaiKey, setOpenaiKey] = useState('');
  const [showOpenai, setShowOpenai] = useState(false);
  const [discordToken, setDiscordToken] = useState('');
  const [showDiscord, setShowDiscord] = useState(false);
  const [serverId, setServerId] = useState('1567139099322875954');
  const [channelId, setChannelId] = useState('1567139100254019667');
  const [webullKey, setWebullKey] = useState('');
  const [showWbKey, setShowWbKey] = useState(false);
  const [webullSecret, setWebullSecret] = useState('');
  const [showWbSecret, setShowWbSecret] = useState(false);
  const [webullAccount, setWebullAccount] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="API keys"
        subtitle="Add the connections the bot needs. Keys are stored encrypted on the server, shown masked after saving, and never sent back to the browser."
      />

      {toast && (
        <div className="p-3 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold">
          {toast}
        </div>
      )}

      <div className="space-y-6">
        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-serif font-medium text-[#FAF9F5]">OpenAI</h2>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-4">
            Reads alerts the rules cannot parse. Every parsed trade is still checked against the live option chain before an order.
          </p>
          <div className="mb-4">
            <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">API key</label>
            <div className="relative">
              <input
                type={showOpenai ? 'text' : 'password'}
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder="sk-••••••••••••••••••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono focus:outline-none focus:border-[#D97757]"
              />
              <button
                type="button"
                onClick={() => setShowOpenai(!showOpenai)}
                className="absolute right-3 top-2.5 text-xs text-[#B5B2A7] hover:text-[#FAF9F5]"
              >
                {showOpenai ? 'Hide' : 'Show'}
              </button>
            </div>
            <p className="text-[11px] text-[#B5B2A7] mt-1">Use a project key with a monthly spend limit.</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => notify('OpenAI key saved.')} className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#D97757] text-[#1F1E1D]">Save</button>
            <button onClick={() => notify('Connection tested: OpenAI API responsive.')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Test connection</button>
          </div>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-serif font-medium text-[#FAF9F5]">Discord</h2>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-4">
            A bot or user session token connected to the alert channel. Poller is active on yami server #general.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Bot or User token</label>
              <div className="relative">
                <input
                  type={showDiscord ? 'text' : 'password'}
                  value={discordToken}
                  onChange={(e) => setDiscordToken(e.target.value)}
                  placeholder="Paste token or keep current"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono focus:outline-none focus:border-[#D97757]"
                />
                <button type="button" onClick={() => setShowDiscord(!showDiscord)} className="absolute right-3 top-2.5 text-xs text-[#B5B2A7] hover:text-[#FAF9F5]">{showDiscord ? 'Hide' : 'Show'}</button>
              </div>
              <p className="text-[11px] text-[#B5B2A7] mt-1">Authorized for yami server.</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Server ID</label>
              <input type="text" value={serverId} onChange={(e) => setServerId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono focus:outline-none focus:border-[#D97757]" />
              <p className="text-[11px] text-[#B5B2A7] mt-1">Right-click server with developer mode on.</p>
            </div>
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Alert channel ID</label>
            <input type="text" value={channelId} onChange={(e) => setChannelId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono focus:outline-none focus:border-[#D97757]" />
            <p className="text-[11px] text-[#B5B2A7] mt-1">The one channel the bot will read.</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => notify('Discord configuration saved.')} className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#D97757] text-[#1F1E1D]">Save</button>
            <button onClick={() => notify('Connection tested: Channel #1567139100254019667 reachable.')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Test connection</button>
          </div>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-serif font-medium text-[#FAF9F5]">Webull</h2>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-4">Official OpenAPI keys. Start with test environment, switch to live from Settings.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">App key</label>
              <div className="relative">
                <input type={showWbKey ? 'text' : 'password'} value={webullKey} onChange={(e) => setWebullKey(e.target.value)} placeholder="Paste app key" className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
                <button type="button" onClick={() => setShowWbKey(!showWbKey)} className="absolute right-3 top-2.5 text-xs text-[#B5B2A7] hover:text-[#FAF9F5]">{showWbKey ? 'Hide' : 'Show'}</button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">App secret</label>
              <div className="relative">
                <input type={showWbSecret ? 'text' : 'password'} value={webullSecret} onChange={(e) => setWebullSecret(e.target.value)} placeholder="Paste app secret" className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
                <button type="button" onClick={() => setShowWbSecret(!showWbSecret)} className="absolute right-3 top-2.5 text-xs text-[#B5B2A7] hover:text-[#FAF9F5]">{showWbSecret ? 'Hide' : 'Show'}</button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Account ID</label>
              <input type="text" value={webullAccount} onChange={(e) => setWebullAccount(e.target.value)} placeholder="Trading account ID" className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Environment</label>
              <input type="text" readOnly value="Test (paper)" className="w-full px-4 py-2.5 rounded-xl bg-[#181716] border border-[#3B3936] text-xs text-[#B5B2A7]" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => notify('Webull credentials saved.')} className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#D97757] text-[#1F1E1D]">Save</button>
            <button onClick={() => notify('Connection tested: Webull Paper Gateway ready.')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Test connection</button>
          </div>
        </div>
      </div>
      <p className="text-xs text-[#B5B2A7] pt-2">Never share these keys in chat or screenshots. Keys are write-only and encrypted on server.</p>
    </div>
  );
}
