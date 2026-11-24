'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Alert sources moved into Integrations. */
export default function SourcesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/integrations');
  }, [router]);
  return (
    <p className="text-xs text-[var(--muted)] p-6">Moved to Integrations…</p>
  );
}
