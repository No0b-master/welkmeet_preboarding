import { createClient } from 'npm:@supabase/supabase-js@2';
import { withSupabase } from 'npm:@supabase/server@1';
import { isIP } from 'node:net';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const eventTypes = ['host_checked', 'host_unchecked', 'whatsapp_share', 'copy_message'];
const utmFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

export default {
  fetch: withSupabase({ auth: 'publishable' }, async (request) => {
    if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    let body;
    try {
      const text = await request.text();
      if (text.length > 5000) return Response.json({ error: 'Request too large' }, { status: 413 });
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }
    if (!uuidPattern.test(body?.session_id || '') || !['visit', 'event'].includes(body?.kind)) {
      return Response.json({ error: 'Invalid activity' }, { status: 400 });
    }
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return Response.json({ error: 'Tracking is not configured' }, { status: 503 });
    const database = createClient(url, key, { auth: { persistSession: false } });
    let table;
    let record;
    if (body.kind === 'visit') {
      const ip = [request.headers.get('cf-connecting-ip'), request.headers.get('x-real-ip'), request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()]
        .find((address) => address && isIP(address)) || null;
      table = 'dashboard_visits';
      record = {
        session_id: body.session_id,
        ip_address: ip,
        page_path: typeof body.page_path === 'string' ? body.page_path.slice(0, 500) : '/',
        ...Object.fromEntries(utmFields.map((field) => [field, typeof body[field] === 'string' ? body[field].trim().slice(0, 200) || null : null])),
      };
    } else {
      if (!eventTypes.includes(body.event_type) || !uuidPattern.test(body.lead_tracking_id || '')) {
        return Response.json({ error: 'Invalid event' }, { status: 400 });
      }
      table = 'dashboard_events';
      record = { session_id: body.session_id, lead_tracking_id: body.lead_tracking_id, event_type: body.event_type };
    }
    const { error } = await database.from(table).insert(record);
    if (error) return Response.json({ error: 'Could not record activity' }, { status: 500 });
    return Response.json({ ok: true });
  }),
};