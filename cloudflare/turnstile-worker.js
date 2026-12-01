const DEFAULT_ALLOWED_ORIGIN = 'https://vectorgestor-prog.github.io';

function getCorsHeaders(request, env) {
  const allowedList = String(env.ALLOWED_ORIGIN || DEFAULT_ALLOWED_ORIGIN)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const requestOrigin = request.headers.get('Origin') || '';
  const matchedOrigin = allowedList.includes(requestOrigin)
    ? requestOrigin
    : allowedList[0] || DEFAULT_ALLOWED_ORIGIN;

  const isAllowed = !requestOrigin || allowedList.includes(requestOrigin);

  return {
    isAllowed,
    headers: {
      'Access-Control-Allow-Origin': matchedOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    },
  };
}

export default {
  async fetch(request, env) {
    const { isAllowed, headers: corsHeaders } = getCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: isAllowed ? 204 : 403, headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
    }

    if (!isAllowed) {
      return new Response(JSON.stringify({ success: false, error: 'Forbidden Origin' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!env.TURNSTILE_SECRET_KEY) {
      return new Response(
        JSON.stringify({ success: false, error: 'TURNSTILE_SECRET_KEY no configurada.' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ success: false, error: 'JSON inválido.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!token) {
      return new Response(JSON.stringify({ success: false, error: 'Token requerido.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const remoteIp = request.headers.get('CF-Connecting-IP');

    // Validación real contra la API de Cloudflare usando TURNSTILE_SECRET_KEY en env
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        ...(remoteIp ? { remoteip: remoteIp } : {}),
      }),
    });

    const outcome = await verifyRes.json();

    return new Response(JSON.stringify({ success: Boolean(outcome?.success) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  },
};
