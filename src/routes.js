const pages = ['dashboard', 'privacy', 'terms', 'delete-account'];

export function pageUrl(page, basePath = '/') {
  return `${basePath.replace(/\/*$/, '/')}${page}`;
}

export function currentPage(location, basePath = '/') {
  const legacyPage = location.hash.slice(1);
  if (pages.includes(legacyPage)) return legacyPage;
  const base = pageUrl('', basePath);
  if (!location.pathname.startsWith(base)) return '';
  const page = location.pathname.slice(base.length).replace(/^\/+|\/+$/g, '');
  return pages.includes(page) ? page : '';
}

export function convertLegacyRoute(location, history, basePath = '/') {
  const page = location.hash.slice(1);
  if (pages.includes(page)) history.replaceState(history.state, '', `${pageUrl(page, basePath)}${location.search}`);
}