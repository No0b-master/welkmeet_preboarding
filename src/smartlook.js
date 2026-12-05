import Smartlook from 'smartlook-client';
import { convertLegacyRoute, currentPage } from './routes.js';

export const smartlookKey = import.meta.env.VITE_SMARTLOOK_PROJECT_KEY?.trim() || 'b002ad8c004651bea3b2c1bfaf6e20fa6b8e3e6e';

convertLegacyRoute(window.location, window.history, import.meta.env.BASE_URL);

if (currentPage(window.location, import.meta.env.BASE_URL) !== 'dashboard') {
  try {
    if (!Smartlook.initialized()) {
      Smartlook.init(smartlookKey, { region: 'eu' });
      Smartlook.record({ forms: false, ips: false, emails: false, numbers: false });
    }
  } catch {
    console.warn('Smartlook recording unavailable.');
  }
}