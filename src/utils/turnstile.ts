export function sanitizeWorkerVerifyUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalDev =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalDev) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export interface TurnstileVerifyResult {
  success: boolean;
  error?: string;
  connectionError?: boolean;
}

export async function verifyTurnstileToken(params: {
  verifyUrl: string;
  token: string;
  name: string;
}): Promise<TurnstileVerifyResult> {
  const safeUrl = sanitizeWorkerVerifyUrl(params.verifyUrl);
  if (!safeUrl) {
    return {
      success: false,
      error: 'URL de verificación Cloudflare Worker inválida.',
    };
  }

  try {
    const res = await fetch(safeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: params.token,
        name: params.name.trim(),
      }),
    });

    const data = (await res.json()) as { success?: boolean; error?: string };
    if (res.ok && data?.success) {
      return { success: true };
    }
    return {
      success: false,
      error: data?.error || 'Verificación fallida. Intenta nuevamente.',
    };
  } catch {
    return {
      success: false,
      connectionError: true,
      error: 'Error de conexión al verificar.',
    };
  }
}
