'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { signupChallengeAction } from '@/libraries/auth/signup-contract';

type Turnstile = {
  render(container: HTMLElement, options: {
    sitekey: string;
    action: string;
    size: 'flexible';
    theme: 'auto';
    'response-field': false;
    callback: (token: string) => void;
    'expired-callback': () => void;
    'error-callback': () => void;
  }): string | undefined;
  remove(id: string): void;
};

export function SignUpTurnstile({ siteKey, onToken }: { siteKey: string; onToken: (token?: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ready || !container.current) return;
    const api = (window as Window & { turnstile?: Turnstile }).turnstile;
    if (!api) {
      setError(true);
      return;
    }
    let active = true;
    const id = api.render(container.current, {
      sitekey: siteKey,
      action: signupChallengeAction,
      size: 'flexible',
      theme: 'auto',
      'response-field': false,
      callback(token) {
        if (!active) return;
        setError(false);
        onToken(token);
      },
      'expired-callback'() {
        if (active) onToken(undefined);
      },
      'error-callback'() {
        if (!active) return;
        setError(true);
        onToken(undefined);
      },
    });
    if (!id) setError(true);
    return () => {
      active = false;
      if (id) api.remove(id);
    };
  }, [onToken, ready, siteKey]);

  return (
    <div>
      <Script id="signup-turnstile" src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setError(true)} />
      <div ref={container} aria-label="Signup Security Check" className="flex justify-center" />
      {error && <p role="alert" className="text-sm text-destructive">The security check could not load. Reload the page to try again.</p>}
    </div>
  );
}
