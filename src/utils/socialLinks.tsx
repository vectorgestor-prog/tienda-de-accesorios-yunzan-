import React from 'react';
import { Facebook, Globe, Instagram, MessageCircle, Send, Youtube } from 'lucide-react';
import { SocialLinkConfig, SocialPlatform } from '../types';

export interface SocialPlatformMeta {
  id: SocialPlatform;
  label: string;
  defaultTitle: string;
  placeholderUrl: string;
  actionText: string;
}

export const SOCIAL_PLATFORM_OPTIONS: SocialPlatformMeta[] = [
  {
    id: 'instagram',
    label: 'Instagram',
    defaultTitle: 'Instagram Oficial',
    placeholderUrl: 'https://instagram.com/tu_tienda',
    actionText: 'Seguir en Instagram',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    defaultTitle: 'TikTok Yunzan',
    placeholderUrl: 'https://www.tiktok.com/@tu_tienda',
    actionText: 'Seguir en TikTok',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    defaultTitle: 'Facebook',
    placeholderUrl: 'https://www.facebook.com/tu_pagina',
    actionText: 'Seguir en Facebook',
  },
  {
    id: 'whatsapp',
    label: 'Grupo / Canal WhatsApp',
    defaultTitle: 'Comunidad WhatsApp',
    placeholderUrl: 'https://whatsapp.com/channel/... o https://chat.whatsapp.com/...',
    actionText: 'Unirme por WhatsApp',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    defaultTitle: 'Canal de Telegram',
    placeholderUrl: 'https://t.me/tu_canal',
    actionText: 'Unirme al Canal',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    defaultTitle: 'Canal YouTube',
    placeholderUrl: 'https://www.youtube.com/@tu_canal',
    actionText: 'Suscribirme',
  },
  {
    id: 'threads',
    label: 'Threads',
    defaultTitle: 'Threads',
    placeholderUrl: 'https://www.threads.net/@tu_tienda',
    actionText: 'Seguir en Threads',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    defaultTitle: 'X Oficial',
    placeholderUrl: 'https://x.com/tu_cuenta',
    actionText: 'Seguir en X',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    defaultTitle: 'Pinterest',
    placeholderUrl: 'https://www.pinterest.com/tu_tienda',
    actionText: 'Seguir en Pinterest',
  },
  {
    id: 'other',
    label: 'Otra red o enlace',
    defaultTitle: 'Comunidad Oficial',
    placeholderUrl: 'https://...',
    actionText: 'Unirme / Seguir',
  },
];

export const VALID_SOCIAL_PLATFORMS = new Set<SocialPlatform>(
  SOCIAL_PLATFORM_OPTIONS.map((item) => item.id)
);

export function getSocialPlatformMeta(platform: SocialPlatform): SocialPlatformMeta {
  return (
    SOCIAL_PLATFORM_OPTIONS.find((item) => item.id === platform) ||
    SOCIAL_PLATFORM_OPTIONS[SOCIAL_PLATFORM_OPTIONS.length - 1]
  );
}

export function inferSocialPlatformFromUrl(rawUrl: string): SocialPlatform {
  const lower = rawUrl.trim().toLowerCase();
  if (!lower) return 'other';
  if (lower.includes('instagram.com') || lower.includes('instagr.am')) return 'instagram';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('facebook.com') || lower.includes('fb.com') || lower.includes('fb.me')) {
    return 'facebook';
  }
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('whatsapp.com') || lower.includes('wa.me')) return 'whatsapp';
  if (lower.includes('t.me/') || lower.includes('telegram.me') || lower.includes('telegram.org')) {
    return 'telegram';
  }
  if (lower.includes('threads.net') || lower.includes('threads.com')) return 'threads';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'x';
  if (lower.includes('pinterest.com') || lower.includes('pin.it')) return 'pinterest';
  return 'other';
}

export function sanitizeExternalSocialUrl(raw: string): { url: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { url: '', error: 'Ingresa la URL de tu red social o comunidad.' };
  }
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { url: '', error: 'Por seguridad, el enlace debe ser una dirección web http:// o https://.' };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (candidate.length < 8 || candidate.length > 500) {
    return { url: '', error: 'La URL debe tener entre 8 y 500 caracteres.' };
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { url: '', error: 'La URL debe comenzar con https:// o http://.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { url: '', error: 'Ingresa un dominio válido (ej. https://instagram.com/tu_tienda).' };
    }
    return { url: parsed.toString() };
  } catch {
    return { url: '', error: 'La URL ingresada no es válida. Ejemplo: https://instagram.com/yunzan' };
  }
}

export function normalizeSocialLinks(rawList: unknown): SocialLinkConfig[] {
  if (!Array.isArray(rawList)) return [];
  const result: SocialLinkConfig[] = [];
  for (let i = 0; i < rawList.length && result.length < 15; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const checkedUrl = sanitizeExternalSocialUrl(String(obj.url || ''));
    if (!checkedUrl.url) continue;

    const rawPlatform = String(obj.platform || 'other') as SocialPlatform;
    const platform: SocialPlatform = VALID_SOCIAL_PLATFORMS.has(rawPlatform)
      ? rawPlatform
      : inferSocialPlatformFromUrl(checkedUrl.url);
    const meta = getSocialPlatformMeta(platform);
    const rawId = String(obj.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId.length >= 1 && rawId.length <= 128 ? rawId : `soc-${i + 1}`;
    const label = String(obj.label || meta.defaultTitle).trim().slice(0, 80) || meta.defaultTitle;
    const handle = String(obj.handle || '').trim().slice(0, 80);

    result.push({
      id,
      platform,
      label,
      ...(handle ? { handle } : {}),
      url: checkedUrl.url,
      active: obj.active !== false,
    });
  }
  return result;
}

export const SocialPlatformIcon: React.FC<{
  platform: SocialPlatform;
  className?: string;
}> = ({ platform, className = 'w-4 h-4' }) => {
  switch (platform) {
    case 'instagram':
      return <Instagram className={className} />;
    case 'facebook':
      return <Facebook className={className} />;
    case 'youtube':
      return <Youtube className={className} />;
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'telegram':
      return <Send className={className} />;
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M4 4l16 16" />
          <path d="M20 4L4 20" />
        </svg>
      );
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M19 12a7 7 0 1 0-2.5 5.4" />
          <path d="M15.5 11.5c0-2-1.2-3.2-3.2-3.2-1.8 0-3 1.1-3 2.8 0 1.7 1.3 2.7 3.3 2.7 1.7 0 2.9-.8 2.9-2.3Z" />
          <path d="M15.5 11.5v2c0 1.4.9 2.2 2.1 2.2 1.2 0 1.9-.9 1.9-2.5" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M10 19l1.8-6.5" />
          <path d="M9.5 14.5c-.6-.9-.7-2.2-.1-3.4.7-1.4 2.3-2.1 3.9-1.7 1.7.4 2.6 2 2.1 3.7-.5 1.6-2 2.4-3.4 2-.6-.2-1-.6-1.2-1.1" />
        </svg>
      );
    default:
      return <Globe className={className} />;
  }
};
