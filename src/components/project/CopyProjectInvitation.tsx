'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CopyProjectInvitation({ href }: { href: string }) {
  const [copied, setCopied] = useState(false);
  const [address, setAddress] = useState('');

  async function copy() {
    const url = new URL(href, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setAddress('');
    } catch {
      setCopied(false);
      setAddress(url);
    }
  }
  return <div className="flex flex-wrap items-center gap-2">
    <Button type="button" variant="outline" size="sm" onClick={copy}><Copy aria-hidden /> Copy Link</Button>
    {copied && <span role="status" className="text-xs text-muted-foreground">Link copied.</span>}
    {address && <input aria-label="Invitation link" className="min-w-0 rounded-md border bg-background px-2 py-1"
      value={address} readOnly onFocus={event => event.currentTarget.select()} />}
  </div>;
}
