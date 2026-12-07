let lastPage;
const trackedLeads = new Set();
const content = {
  contents: [{ content_id: 'welkmeet-waitlist', content_type: 'product', content_name: 'WelkMeet Waitlist' }],
};

function track(event, eventId) {
  if (typeof window.ttq?.track !== 'function') {
    console.warn('TikTok tracking unavailable.');
    return;
  }
  try {
    if (eventId) window.ttq.track(event, { ...content }, { event_id: eventId });
    else window.ttq.track(event, { ...content });
  } catch {
    console.error('TikTok conversion delivery failed');
  }
}

export function trackTikTokPage(page) {
  if (page === lastPage) return;
  const firstPage = lastPage === undefined;
  lastPage = page;
  if (page === 'dashboard') return;

  const initialized = window.welkmeetInitializeTikTok?.();
  // The HTML bootstrap already sends the initial PageView.
  if (!firstPage && !initialized) {
    try { window.ttq?.page(); } catch { console.error('TikTok page-view delivery failed'); }
  }
  if (page === '') track('ViewContent');
}

export function trackTikTokLead(eventId, created) {
  if (created !== true || !eventId || trackedLeads.has(eventId)) return;
  trackedLeads.add(eventId);
  track('Lead', eventId);
}
