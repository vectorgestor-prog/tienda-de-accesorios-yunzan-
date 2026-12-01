import React, { useEffect, useRef } from 'react';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'dark' | 'light' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

interface TurnstileWidgetProps {
  siteKey: string;
  theme?: 'dark' | 'light' | 'auto';
  resetTrigger?: number;
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function ensureTurnstileScript(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  return new Promise((resolve, reject) => {
    let existing = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]'
    );

    if (!existing) {
      existing = document.createElement('script');
      existing.src = TURNSTILE_SCRIPT_SRC;
      existing.async = true;
      existing.defer = true;
      document.head.appendChild(existing);
    }

    let attempts = 0;
    const maxAttempts = 80; // ~8s
    const timer = window.setInterval(() => {
      attempts += 1;
      if (window.turnstile) {
        window.clearInterval(timer);
        resolve(window.turnstile);
      } else if (attempts >= maxAttempts) {
        window.clearInterval(timer);
        reject(new Error('No se pudo cargar Cloudflare Turnstile.'));
      }
    }, 100);
  });
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  siteKey,
  theme = 'dark',
  resetTrigger = 0,
  onVerify,
  onExpire,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onVerify, onExpire, onError });

  useEffect(() => {
    callbacksRef.current = { onVerify, onExpire, onError };
  }, [onVerify, onExpire, onError]);

  useEffect(() => {
    const cleanKey = siteKey.trim();
    if (!cleanKey || !containerRef.current) return;

    let cancelled = false;

    ensureTurnstileScript()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        if (widgetIdRef.current) {
          try {
            api.remove(widgetIdRef.current);
          } catch {
            // Ignore cleanup if already removed
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: cleanKey,
          theme,
          callback: (token: string) => callbacksRef.current.onVerify(token),
          'expired-callback': () => callbacksRef.current.onExpire?.(),
          'error-callback': () => callbacksRef.current.onError?.(),
        });
      })
      .catch(() => {
        if (!cancelled) {
          callbacksRef.current.onError?.();
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore unmount cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme]);

  useEffect(() => {
    if (resetTrigger > 0 && widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset errors
      }
    }
  }, [resetTrigger]);

  return (
    <div className="pt-1">
      <div
        ref={containerRef}
        className="cf-turnstile min-h-[65px]"
        data-sitekey={siteKey}
        data-theme={theme}
      />
    </div>
  );
};
