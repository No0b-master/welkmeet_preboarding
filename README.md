# Welkmeet pre-onboarding

## Run locally

1. Install dependencies with `npm install`.
2. Set `VITE_APP_NAME` in `.env` to change the product name. Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable/anon key. Values in `.env.local` override `.env`, so update or remove `VITE_APP_NAME` there too if you use it. Restart the dev server after changing environment variables. Never put a service role key in a Vite environment variable.
3. Run `supabase/schema.sql` in the Supabase SQL editor on a new project. It creates an insert-only public waitlist and prevents duplicate email addresses. The script is intended to be run once.
4. Start the site with `npm run dev`.

Signups will show an unavailable message until the Supabase environment variables are configured. Check entries in the Supabase dashboard with an authorized account.

## Deploy to GitHub Pages

1. In the GitHub repository, open Settings > Pages and select GitHub Actions as the source.
2. Under Settings > Secrets and variables > Actions, add repository secrets or variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. You can also add them to the `github-pages` environment. Use the project URL and publishable/anon key, never a secret or service role key. These values are included in the public site bundle.
3. Optionally add a repository variable named `VITE_APP_NAME` to change the displayed name. It defaults to Welkmeet.
4. Configure your custom domain in Settings > Pages, then point its DNS records to GitHub Pages. Enable Enforce HTTPS when available.
5. Push to `main` or run the Deploy to GitHub Pages workflow manually from the Actions tab. The site is built for the root of your custom domain.

The root-path build requires the custom domain to be configured. To use the default `https://no0b-master.github.io/welkmeet_preboarding/` address instead, change `SITE_BASE_PATH` in `.github/workflows/deploy.yml` to `/welkmeet_preboarding/`. Before launching, review the privacy policy and terms with your legal team, add a real privacy contact, configure abuse protection, and connect your domain.