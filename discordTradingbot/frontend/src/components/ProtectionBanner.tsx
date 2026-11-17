'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { authHeaders } from '../lib/auth';

export default function ProtectionBanner() {
  const { token } = useAuth();
  const [softwareOnly, setSoftwareOnly] = useState(true);

  useEffect(() => {
    if (!token) return;
    fetch('/api/health/desk', { headers: authHeaders(token), cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.software_stops_only === 'boolean') setSoftwareOnly(d.software_stops_only);
      })
      .catch(() => {});
  }, [token]);

  if (!softwareOnly) return null;

  return (
    <div className="mb-4 rounded-xl border border-[#E8C98A]/40 bg-[#3A3220]/80 px-3 py-2 text-[11px] text-[#E8C98A] flex flex-wrap items-center justify-between gap-2">
      <span>
        Protection degraded: stops are <strong>software-only</strong> (polling). If this process or broker API dies,
        positions are unprotected until restart.
      </span>
      <Link href="/health" className="underline hover:text-[#FAF9F5]">
        Health
      </Link>
    </div>
  );
}
