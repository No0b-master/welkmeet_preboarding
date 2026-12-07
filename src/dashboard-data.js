export async function loadTable(client, table) {
  const rows = [];
  let lastId = null;
  while (true) {
    let query = client.from(table).select('*').order('id', { ascending: true }).limit(1000);
    if (lastId !== null) query = query.gt('id', lastId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data.length) return rows;
    rows.push(...data);
    lastId = data.at(-1).id;
  }
}

export function paginateRows(rows, requestedPage) {
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const offset = (page - 1) * pageSize;
  return {
    rows: rows.slice(offset, offset + pageSize),
    page,
    totalPages,
    start: rows.length ? offset + 1 : 0,
    end: Math.min(offset + pageSize, rows.length),
  };
}

export function buildDashboardData(leads, visits, events) {
  const groups = new Map();
  const sessionIps = new Map();
  const sessions = new Map();
  const leadEvents = new Map();
  const uniqueIps = new Set();
  const groupFor = (record) => {
    const source = record.utm_source?.trim() || '(direct)';
    const campaign = record.utm_campaign?.trim() || '(none)';
    const key = JSON.stringify([source, campaign]);
    if (!groups.has(key)) groups.set(key, { source, campaign, visits: 0, ips: new Set(), leads: 0 });
    return groups.get(key);
  };
  const sessionFor = (record) => {
    if (!record.session_id) return null;
    if (!sessions.has(record.session_id)) sessions.set(record.session_id, { sessionId: record.session_id, ips: new Set(), names: new Set(), source: '(direct)', campaign: '(none)', visits: 0, hostClicked: false, whatsapp: 0, copy: 0, lastSeen: '', lastVisit: '' });
    const session = sessions.get(record.session_id);
    if (record.created_at && record.created_at > session.lastSeen) session.lastSeen = record.created_at;
    return session;
  };

  for (const visit of visits) {
    const group = groupFor(visit);
    group.visits += 1;
    const session = sessionFor(visit);
    if (session) {
      session.visits += 1;
      if (!session.lastVisit || (visit.created_at && visit.created_at > session.lastVisit)) {
        session.source = visit.utm_source?.trim() || '(direct)';
        session.campaign = visit.utm_campaign?.trim() || '(none)';
        session.lastVisit = visit.created_at || 'unknown';
      }
    }
    if (visit.ip_address) {
      group.ips.add(visit.ip_address);
      uniqueIps.add(visit.ip_address);
      if (!sessionIps.has(visit.session_id)) sessionIps.set(visit.session_id, new Set());
      sessionIps.get(visit.session_id).add(visit.ip_address);
      session?.ips.add(visit.ip_address);
    }
  }
  for (const event of events) {
    const session = sessionFor(event);
    if (session) {
      if (event.event_type === 'host_checked' || event.event_type === 'host_unchecked') session.hostClicked = true;
      if (event.event_type === 'whatsapp_share') session.whatsapp += 1;
      if (event.event_type === 'copy_message') session.copy += 1;
    }
    if (!event.lead_tracking_id) continue;
    if (!leadEvents.has(event.lead_tracking_id)) leadEvents.set(event.lead_tracking_id, { hostClicked: false, whatsapp: 0, copy: 0 });
    const counts = leadEvents.get(event.lead_tracking_id);
    if (event.event_type === 'host_checked' || event.event_type === 'host_unchecked') counts.hostClicked = true;
    if (event.event_type === 'whatsapp_share') counts.whatsapp += 1;
    if (event.event_type === 'copy_message') counts.copy += 1;
  }
  const enrichedLeads = leads.map((lead) => {
    groupFor(lead).leads += 1;
    const session = sessionFor({ session_id: lead.visitor_session_id, created_at: lead.created_at });
    if (session) {
      if (lead.name) session.names.add(lead.name);
      if (!session.lastVisit) {
        session.source = lead.utm_source?.trim() || '(direct)';
        session.campaign = lead.utm_campaign?.trim() || '(none)';
      }
    }
    return {
      ...lead,
      ips: [...new Set([lead.ip_address, ...(sessionIps.get(lead.visitor_session_id) || [])].filter(Boolean))],
      engagement: leadEvents.get(lead.lead_tracking_id) || { hostClicked: false, whatsapp: 0, copy: 0 },
    };
  }).sort((first, second) => String(second.created_at).localeCompare(String(first.created_at)));

  return {
    leads: enrichedLeads,
    uniqueVisitors: uniqueIps.size,
    visitsWithoutIp: visits.filter((visit) => !visit.ip_address).length,
    sessions: [...sessions.values()].map(({ ips, names, lastVisit, ...session }) => ({ ...session, ips: [...ips], names: [...names] }))
      .sort((first, second) => second.lastSeen.localeCompare(first.lastSeen)),
    campaigns: [...groups.values()].map(({ ips, ...group }) => ({ ...group, uniqueVisitors: ips.size }))
      .sort((first, second) => second.visits - first.visits || second.leads - first.leads || first.source.localeCompare(second.source)),
  };
}

export function toCsv(rows, columns) {
  const cell = (value) => {
    let text = value == null ? '' : String(value);
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [columns.map(({ label }) => cell(label)).join(','), ...rows.map((row) => columns.map(({ value }) => cell(value(row))).join(','))].join('\r\n');
}