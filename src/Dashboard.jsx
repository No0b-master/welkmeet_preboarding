import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, LogOut, RefreshCw, Search } from 'lucide-react';
import { buildDashboardData, loadTable, paginateRows, toCsv } from './dashboard-data.js';

function downloadCsv(filename, rows, columns) {
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const leadColumns = [
  ['Name', (lead) => lead.name], ['Mobile', (lead) => lead.phone], ['Email', (lead) => lead.email],
  ['Emirate', (lead) => lead.place], ['IP-guessed emirate', (lead) => lead.ip_guessed_emirate],
  ['Signup IP', (lead) => lead.ip_address], ['Associated IPs', (lead) => lead.ips.join(', ')], ['Open to host', (lead) => lead.wants_to_host ? 'Yes' : 'No'],
  ['Host clicked', (lead) => lead.lead_tracking_id ? (lead.engagement.hostClicked ? 'Yes' : 'No') : 'Not tracked'],
  ['WhatsApp clicks', (lead) => lead.lead_tracking_id ? lead.engagement.whatsapp : ''],
  ['Copy clicks', (lead) => lead.lead_tracking_id ? lead.engagement.copy : ''],
  ['UTM source', (lead) => lead.utm_source], ['UTM campaign', (lead) => lead.utm_campaign],
  ['UTM medium', (lead) => lead.utm_medium], ['UTM term', (lead) => lead.utm_term],
  ['UTM content', (lead) => lead.utm_content], ['Created at', (lead) => lead.created_at],
  ['Session ID', (lead) => lead.visitor_session_id], ['Lead / Smartlook ID', (lead) => lead.lead_tracking_id],
].map(([label, value]) => ({ label, value }));

const visitColumns = ['id', 'created_at', 'session_id', 'ip_address', 'page_path', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']
  .map((field) => ({ label: field, value: (row) => row[field] }));
const eventColumns = ['id', 'created_at', 'session_id', 'lead_tracking_id', 'event_type']
  .map((field) => ({ label: field, value: (row) => row[field] }));
const sessionColumns = [
  ['Session ID', (session) => session.sessionId], ['IP addresses', (session) => session.ips.join(', ')],
  ['Lead', (session) => session.names.join(', ') || 'No signup'], ['UTM source', (session) => session.source],
  ['UTM campaign', (session) => session.campaign], ['Visits', (session) => session.visits],
  ['Host clicked', (session) => session.hostClicked ? 'Yes' : 'No'], ['WhatsApp clicks', (session) => session.whatsapp],
  ['Copy clicks', (session) => session.copy], ['Last seen', (session) => session.lastSeen],
].map(([label, value]) => ({ label, value }));

const campaignColumns = [
  ['UTM source', (campaign) => campaign.source], ['UTM campaign', (campaign) => campaign.campaign],
  ['Visits', (campaign) => campaign.visits.toLocaleString()],
  ['Unique IPs', (campaign) => campaign.uniqueVisitors.toLocaleString()],
  ['Leads', (campaign) => campaign.leads.toLocaleString()],
].map(([label, value]) => ({ label, value }));

function DashboardTable({ rows, columns, label, emptyMessage, className = '' }) {
  const [requestedPage, setPage] = useState(1);
  const { rows: pageRows, page, totalPages, start, end } = paginateRows(rows, requestedPage);

  useEffect(() => { setPage(page); }, [page]);

  return <>
    <div className="dashboard-table-wrap"><table className={`dashboard-table ${className}`} aria-label={label}>
      <thead><tr>{columns.map(({ label: heading }) => <th key={heading}>{heading}</th>)}</tr></thead>
      <tbody>{pageRows.map((row) => <tr key={row.id ?? row.sessionId ?? JSON.stringify([row.source, row.campaign])}>
        {columns.map(({ label: heading, value }) => {
          const cell = value(row);
          return <td key={heading}>{cell || cell === 0 ? cell : '—'}</td>;
        })}
      </tr>)}
      {!rows.length && <tr><td colSpan={columns.length}>{emptyMessage}</td></tr>}</tbody>
    </table></div>
    <nav className="dashboard-pagination" aria-label={`${label} pagination`}>
      <span role="status">Showing {start.toLocaleString()}–{end.toLocaleString()} of {rows.length.toLocaleString()}</span>
      <div className="dashboard-pagination-controls">
        <button className="dashboard-action" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page.toLocaleString()} of {totalPages.toLocaleString()}</span>
        <button className="dashboard-action" type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </nav>
  </>;
}

export default function Dashboard({ client, appName }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [access, setAccess] = useState('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [visitorQuery, setVisitorQuery] = useState('');
  const [source, setSource] = useState('');
  const [intent, setIntent] = useState('all');
  const requestVersion = useRef(0);

  useEffect(() => {
    if (!client) { setAuthLoading(false); return; }
    let active = true;
    client.auth.getSession().then(({ data: result }) => {
      if (active) { setSession(result.session); setAuthLoading(false); }
    }).catch(() => { if (active) { setMessage('Could not check your session. Please try again.'); setAuthLoading(false); } });
    const { data: subscription } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) { setSession(nextSession); setAuthLoading(false); }
    });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, [client]);

  async function refresh() {
    const version = ++requestVersion.current;
    setRefreshing(true);
    setMessage('');
    try {
      const [leads, visits, events] = await Promise.all(['waitlist', 'dashboard_visits', 'dashboard_events'].map((table) => loadTable(client, table)));
      if (version === requestVersion.current) setData({ ...buildDashboardData(leads, visits, events), visits, events });
    } catch {
      if (version === requestVersion.current) setMessage('Could not load dashboard data. Check the database setup and try again.');
    } finally {
      if (version === requestVersion.current) setRefreshing(false);
    }
  }

  useEffect(() => {
    let active = true;
    setData(null);
    if (!client || !session) { setAccess('checking'); return () => { active = false; }; }
    setAccess('checking');
    client.rpc('is_dashboard_admin').then(({ data: allowed, error }) => {
      if (!active) return;
      if (error) { setAccess('error'); return; }
      if (!allowed) { setAccess('denied'); return; }
      setAccess('allowed');
      refresh();
    });
    return () => { active = false; requestVersion.current += 1; };
  }, [client, session?.user?.id]);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setMessage('Could not sign in. Check your email and password.');
    } catch {
      setMessage('Could not connect. Please try again.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  if (!client) return <main className="dashboard-login"><p>Dashboard is not configured.</p><a href={import.meta.env.BASE_URL}>Back to site</a></main>;
  if (authLoading || (session && access === 'checking')) return <main className="dashboard-login"><p role="status">Checking access...</p></main>;
  if (!session) return (
    <main className="dashboard-login">
      <a className="dashboard-back" href={import.meta.env.BASE_URL}><ArrowLeft size={16} /> Back to site</a>
      <div className="dashboard-login-inner">
        <p className="dashboard-kicker">{appName.toUpperCase()} / PRIVATE</p>
        <h1>Leads dashboard.</h1>
        <p>Sign in to your account.</p>
        <form className="dashboard-login-form" onSubmit={signIn}>
          <label htmlFor="admin-email">Email</label>
          <input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="admin-password">Password</label>
          <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {message && <p className="dashboard-error" role="alert">{message}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
      </div>
    </main>
  );
  if (access === 'denied' || access === 'error') return (
    <main className="dashboard-login"><div className="dashboard-login-inner">
      <p className="dashboard-kicker">{appName.toUpperCase()} / PRIVATE</p>
      <h1>{access === 'denied' ? 'Access denied.' : 'Access unavailable.'}</h1>
      <p>{access === 'denied' ? 'This account does not have dashboard access.' : 'Could not verify access. Check the dashboard database setup.'}</p>
      <button className="dashboard-action" type="button" onClick={() => client.auth.signOut()}><LogOut size={16} /> Sign out</button>
    </div></main>
  );

  const sources = [...new Set((data?.campaigns || []).map((campaign) => campaign.source))].sort();
  const search = query.trim().toLowerCase();
  const visitorSearch = visitorQuery.trim().toLowerCase();
  const filteredSessions = (data?.sessions || []).filter((item) => !visitorSearch || [item.sessionId, ...item.ips, ...item.names, item.source, item.campaign].join(' ').toLowerCase().includes(visitorSearch));
  const filteredLeads = (data?.leads || []).filter((lead) => {
    const searchable = [lead.name, lead.phone, lead.email, lead.place, lead.ip_guessed_emirate, ...lead.ips, lead.utm_source, lead.utm_campaign, lead.utm_medium, lead.utm_term, lead.utm_content].join(' ').toLowerCase();
    return (!search || searchable.includes(search)) && (!source || (lead.utm_source?.trim() || '(direct)') === source)
      && (intent === 'all' || (intent === 'host' && lead.wants_to_host) || (intent === 'clicked' && lead.engagement.hostClicked) || (intent === 'shared' && lead.engagement.whatsapp > 0) || (intent === 'copied' && lead.engagement.copy > 0));
  });

  return (
    <div className="dashboard">
      <header className="dashboard-header"><a className="dashboard-wordmark" href={import.meta.env.BASE_URL}>{appName}<span>.</span></a><span className="dashboard-header-title">LEADS DASHBOARD</span><button className="dashboard-icon-button" type="button" onClick={() => client.auth.signOut()} title="Sign out" aria-label="Sign out"><LogOut size={19} /></button></header>
      <main className="dashboard-content">
        <div className="dashboard-title"><div><p className="dashboard-kicker">OVERVIEW / {appName.toUpperCase()}</p><h1>Traffic & leads.</h1></div><button className="dashboard-action" type="button" onClick={refresh} disabled={refreshing}><RefreshCw size={16} />{refreshing ? 'Refreshing...' : 'Refresh'}</button></div>
        {message && <p className="dashboard-error" role="alert">{message}</p>}
        {!data ? <p role="status">{refreshing ? 'Loading dashboard...' : 'No dashboard data available.'}</p> : <>
          <section aria-labelledby="traffic-heading">
            <div className="dashboard-section-heading"><div><p className="dashboard-kicker">01 / TRAFFIC</p><h2 id="traffic-heading">Traffic overview</h2></div><div className="dashboard-actions"><a className="dashboard-action" href="https://app.smartlook.com/" target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Smartlook</a><button className="dashboard-action" type="button" onClick={() => downloadCsv('welkmeet-visits.csv', data.visits, visitColumns)}><Download size={16} /> Export visits</button><button className="dashboard-action" type="button" onClick={() => downloadCsv('welkmeet-events.csv', data.events, eventColumns)}><Download size={16} /> Export events</button></div></div>
            <div className="dashboard-stats"><div><span>Page visits</span><strong>{data.visits.length.toLocaleString()}</strong></div><div><span>Unique visitors by IP</span><strong>{data.uniqueVisitors.toLocaleString()}</strong></div><div><span>Leads</span><strong>{data.leads.length.toLocaleString()}</strong></div><div><span>Open to host</span><strong>{data.leads.filter((lead) => lead.wants_to_host).length.toLocaleString()}</strong></div></div>
            <p className="dashboard-note">Unique visitors are distinct IP addresses; shared networks can represent multiple people. {data.visitsWithoutIp.toLocaleString()} visits have no recorded IP. Lead totals exclude 317 signups held outside this database; historical leads may not have activity data.</p>
            <DashboardTable rows={data.campaigns} columns={campaignColumns} label="Traffic overview" emptyMessage="No traffic or leads recorded yet." />
            <div className="dashboard-sessions">
              <div className="dashboard-section-heading"><h3>Visitor sessions <span>{filteredSessions.length.toLocaleString()}</span></h3><button className="dashboard-action" type="button" onClick={() => downloadCsv('welkmeet-sessions.csv', filteredSessions, sessionColumns)}><Download size={16} /> Export sessions</button></div>
              <p className="dashboard-note">Sessions group activity in the same browser tab and can include visitors who have not signed up.</p>
              <div className="dashboard-filters"><label className="dashboard-search"><Search size={18} /><span className="dashboard-sr-only">Search visitor sessions</span><input type="search" placeholder="Search IP, source, campaign or lead" value={visitorQuery} onChange={(event) => setVisitorQuery(event.target.value)} /></label></div>
              <DashboardTable key={visitorQuery} rows={filteredSessions} columns={sessionColumns} label="Visitor sessions" emptyMessage="No visitor sessions match this search." />
            </div>
          </section>
          <section className="dashboard-leads" aria-labelledby="leads-heading">
            <div className="dashboard-section-heading"><div><p className="dashboard-kicker">02 / PEOPLE</p><h2 id="leads-heading">Leads <span>{filteredLeads.length.toLocaleString()}</span></h2></div><button className="dashboard-action" type="button" onClick={() => downloadCsv('welkmeet-leads.csv', filteredLeads, leadColumns)}><Download size={16} /> Export filtered leads</button></div>
            <div className="dashboard-filters"><label className="dashboard-search"><Search size={18} /><span className="dashboard-sr-only">Search leads</span><input type="search" placeholder="Search name, phone, email or UTM" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label><span className="dashboard-sr-only">Filter by source</span><select value={source} onChange={(event) => setSource(event.target.value)}><option value="">All sources</option>{sources.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span className="dashboard-sr-only">Filter by intent</span><select value={intent} onChange={(event) => setIntent(event.target.value)}><option value="all">All intent</option><option value="host">Open to host</option><option value="clicked">Clicked host</option><option value="shared">Shared on WhatsApp</option><option value="copied">Copied message</option></select></label></div>
            <DashboardTable key={JSON.stringify([query, source, intent])} rows={filteredLeads} columns={leadColumns} label="Leads" className="dashboard-lead-table" emptyMessage="No leads match these filters." />
          </section>
        </>}
      </main>
    </div>
  );
}