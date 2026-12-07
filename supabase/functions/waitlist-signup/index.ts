import { withSupabase } from 'npm:@supabase/server@1';
import { isIP } from 'node:net';

const emirates = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'];
const utmFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

async function hash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export default {
  fetch: withSupabase({ auth: 'publishable' }, async (request, context) => {
    if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    const pixelId = Deno.env.get('META_PIXEL_ID');
    const token = Deno.env.get('META_ACCESS_TOKEN');
    const metaConfigured = Boolean(pixelId && /^\d+$/.test(pixelId) && token);

    let body;
    try {
      const text = await request.text();
      if (text.length > 10000) return Response.json({ error: 'Request too large' }, { status: 413 });
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }
    if (metaConfigured && body?.pixel_id !== pixelId) return Response.json({ error: 'Meta pixel configuration mismatch' }, { status: 503 });

    const entry = body?.entry;
    const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
    const phone = typeof entry?.phone === 'string' ? entry.phone : '';
    const email = typeof entry?.email === 'string' ? entry.email.trim() || null : null;
    const leadTrackingId = entry?.lead_tracking_id ?? null;
    const visitorSessionId = entry?.visitor_session_id ?? null;
    const place = entry?.place;
    const guess = entry?.ip_guessed_emirate;
    const eventId = body?.event_id;
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!name || name.length > 100 || !/^\+?\d{7,15}$/.test(phone) || (email !== null && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) || (leadTrackingId !== null && (typeof leadTrackingId !== 'string' || !uuidPattern.test(leadTrackingId))) || (visitorSessionId !== null && (typeof visitorSessionId !== 'string' || !uuidPattern.test(visitorSessionId))) || !emirates.includes(place) || (guess != null && !emirates.includes(guess)) || typeof entry?.wants_to_host !== 'boolean' || typeof eventId !== 'string' || !uuidPattern.test(eventId)) {
      return Response.json({ error: 'Invalid signup details' }, { status: 400 });
    }
    const attribution = Object.fromEntries(utmFields.map((field) => [field, typeof entry[field] === 'string' ? entry[field].trim().slice(0, 200) || null : null]));
    const visitorIp = [request.headers.get('cf-connecting-ip'), request.headers.get('x-real-ip'), request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()]
      .find((address) => address && isIP(address)) || null;
    const { error } = await context.supabase.from('waitlist')
      .insert({ name, phone, email, lead_tracking_id: leadTrackingId, visitor_session_id: visitorSessionId, place, ip_guessed_emirate: guess ?? null, wants_to_host: entry.wants_to_host, ...attribution })
      .setHeader('x-welkmeet-origin-ip', visitorIp || 'unavailable');
    if (error) return Response.json({ code: error.code }, { status: error.code === '23505' ? 409 : 500 });

    if (!metaConfigured) return Response.json({ ok: true, created: true, meta_sent: false });

    let metaSent = false;
    try {
      const digits = phone.replace(/\D/g, '');
      const normalizedPhone = /^0\d{9}$/.test(digits) ? `971${digits.slice(1)}` : digits.startsWith('00') ? digits.slice(2) : digits;
      const userData: Record<string, unknown> = {
        ph: [await hash(normalizedPhone)],
        fn: [await hash(name.split(/\s+/)[0].toLowerCase())],
      };
      const ipAddress = visitorIp;
      const userAgent = request.headers.get('user-agent');
      if (ipAddress) userData.client_ip_address = ipAddress;
      if (userAgent) userData.client_user_agent = userAgent;
      if (typeof body.fbp === 'string' && /^fb\.1\.\d+\.\d+$/.test(body.fbp)) userData.fbp = body.fbp;
      if (typeof body.fbc === 'string' && /^fb\.1\.\d+\.[\w-]+$/.test(body.fbc)) userData.fbc = body.fbc;
      const response = await fetch(`https://graph.facebook.com/v27.0/${pixelId}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ data: [{ event_name: 'Lead', event_time: Math.floor(Date.now() / 1000), event_id: eventId, action_source: 'website', event_source_url: 'https://welkmeet.com/', user_data: userData, custom_data: { content_name: 'waitlist', emirate: place, wants_to_host: entry.wants_to_host } }] }),
        signal: AbortSignal.timeout(5000),
      });
      metaSent = response.ok;
    } catch {
      metaSent = false;
    }
    if (!metaSent) console.error('Meta conversion delivery failed');
    return Response.json({ ok: true, created: true, meta_sent: metaSent });
  }),
};