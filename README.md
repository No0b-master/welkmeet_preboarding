# Welkmeet pre-onboarding

## Run locally

1. Install dependencies with `npm install`.
2. Set `VITE_APP_NAME` in `.env` to change the product name. Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable/anon key. Values in `.env.local` override `.env`, so update or remove `VITE_APP_NAME` there too if you use it. Restart the dev server after changing environment variables. Never put a service role key in a Vite environment variable.
3. Run `supabase/schema.sql` in the Supabase SQL editor on a new project. It creates an insert-only public waitlist and prevents duplicate email addresses. The script is intended to be run once.
4. Start the site with `npm run dev`.

Signups will show an unavailable message until the Supabase environment variables are configured. Check entries in the Supabase dashboard with an authorized account. Before launching, review the privacy policy and terms with your legal team, add a real privacy contact, configure abuse protection, and connect your domain. Configure your hosting provider to serve `index.html` for the `/privacy` and `/terms` routes.