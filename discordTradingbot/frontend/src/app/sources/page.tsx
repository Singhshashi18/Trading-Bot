'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

export default function SourcesPage() {
  const [selectedMethod, setSelectedMethod] = useState<'bot' | 'follow' | 'import'>('bot');

  const methods = [
    {
      id: 'bot' as const,
      title: 'Discord bot',
      desc: 'A server admin adds the bot to the alert channel. Real-time, no delay.',
      liveNote: 'Live: the bot reads one channel through Discord gateway / poller bridge. Active on yami server #general.',
    },
    {
      id: 'follow' as const,
      title: 'Follow into own server',
      desc: 'For announcement channels that allow following into a server you control.',
      liveNote: 'Forward announcements directly to your private Discord server where bot has admin rights.',
    },
    {
      id: 'import' as const,
      title: 'Import export file',
      desc: 'Upload a chat export (JSON) to replay past alerts for testing.',
      liveNote: 'Load DiscordChatExporter JSON files to replay 20-30 past alerts without touching live markets.',
    },
  ];

  const currentMethod = methods.find((m) => m.id === selectedMethod) || methods[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alert sources"
        subtitle="Where alerts come from, and the connections the bot depends on."
      />

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-base font-serif font-medium text-[#FAF9F5] mb-4">How alerts arrive</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          {methods.map((m) => {
            const isSelected = selectedMethod === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMethod(m.id)}
                className={`p-4 rounded-xl text-left border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#D97757] bg-[#2F2D2A]'
                    : 'border-[#3B3936] bg-[#1F1E1D]/50 hover:bg-[#2F2D2A]/40'
                }`}
              >
                <h3 className="text-sm font-semibold text-[#FAF9F5] mb-1.5">{m.title}</h3>
                <p className="text-xs text-[#B5B2A7] leading-relaxed">{m.desc}</p>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[#B5B2A7] pt-3 border-t border-[#3B3936]/60">
          {currentMethod.liveNote}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">Alert channel</h3>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-3">Monitoring yami server #general</p>
          <span className="text-xs font-mono text-[#FAF9F5]">Channel ID: 1567139100254019667</span>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">Broker API (paper)</h3>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-3">Webull test environment. Last sync 12s ago.</p>
          <span className="text-xs font-mono text-[#FAF9F5]">App key: &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;3f9a</span>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">OpenAI</h3>
            <StatusChip status="Connected" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-3">Used only for alerts the rules cannot read.</p>
          <span className="text-xs font-mono text-[#FAF9F5]">API key: &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;c41d</span>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">Notifications</h3>
            <StatusChip status="Not set up" />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-3">Choose Discord webhook or Telegram.</p>
          <span className="text-xs font-mono text-[#B5B2A7]">Webhook: not set</span>
        </div>
      </div>
    </div>
  );
}

