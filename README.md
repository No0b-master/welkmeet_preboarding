# Welkmeet pre-onboarding

## Run locally

1. Install dependencies with `npm install`.
2. Set `VITE_APP_NAME` in `.env` to change the product name. Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable/anon key. Values in `.env.local` override `.env`, so update or remove `VITE_APP_NAME` there too if you use it. Restart the dev server after changing environment variables. Never put a service role key in a Vite environment variable.
3. Run `supabase/schema.sql` in the Supabase SQL editor on a new project. It creates an insert-only public waitlist and prevents duplicate phone numbers. The script is intended to be run once. If you already ran the earlier email-based schema, run `supabase/migrate_to_phone.sql` instead; it preserves existing entries and their email addresses.
4. Start the site with `npm run dev`.

Signups will show an unavailable message until the Supabase environment variables are configured. Check entries in the Supabase dashboard with an authorized account. The browser requests an approximate location from FreeIPAPI to suggest an emirate; visitors can change it, and can select one manually if the lookup fails.

For an existing waitlist, run `supabase/migrate_v3.sql` in the Supabase SQL editor before deploying. It adds the original IP-based emirate guess, host preference, and a public count-only function. The displayed count includes 317 existing signups outside the database in addition to the database rows. Adjust the offset if those signups are imported to avoid counting them twice. If you have not yet applied the phone and UTM migrations, run them first. New projects using `supabase/schema.sql` already include these fields and the count function.

## Leads dashboard

Before deploying the updated frontend, run `supabase/migrate_dashboard.sql` in the Supabase SQL editor after the existing schema and migrations. This adds optional email and tracking identifiers to signups, private visit and event tables, and admin-only read policies. The new form requires these columns; deploying it before the migration will break signups. Then run `supabase/migrate_waitlist_ip.sql` to add the waitlist IP column and capture IPs from visits or signup request headers. Rerun it if you applied an earlier version of the migration. Deploy both functions: `supabase functions deploy track-activity` and `supabase functions deploy waitlist-signup`. The tracking function uses the Supabase-provided `SUPABASE_SERVICE_ROLE_KEY` server-side; never expose it in Vite or the browser. Confirm both functions are deployed to the same project as the site.

Create an admin user in Supabase Authentication with an email and password. Supabase Auth stores the password securely; the private `admin_users` table stores only the linked user ID and email, not the password. In the SQL editor, allowlist that existing user (replace the example email with the actual admin account):

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users where lower(email) = lower('abdul.rehman@welkmeet.com')
on conflict (user_id) do update set email = excluded.email;
```

Open `https://welkmeet.com/dashboard` and sign in with that account. Authentication alone does not grant access: only users listed in `admin_users` with matching Supabase Auth accounts can read leads, IPs, visits, or events. Remove an account from `admin_users` to revoke access. If an admin's Auth email changes, update the matching email in `admin_users` as well. Rerunning `migrate_dashboard.sql` upgrades an existing `dashboard_admins` allowlist without removing its users; legacy admin accounts must have an email in Supabase Auth. Disable public account creation if it is not needed, protect admin accounts with strong passwords and MFA where available, and never store a dashboard password in frontend configuration. The dashboard supports filtering and CSV exports for leads, visitor sessions, raw visits and events; its lead count covers database records only and does not include the 317 signups held elsewhere.

Smartlook is configured with the supplied project key and EU region. Set `VITE_SMARTLOOK_PROJECT_KEY` in local configuration and GitHub Actions variables only to override the project key. Recordings cover the public site, pause on the private dashboard, and are configured not to capture form values, IPs, emails, or numbers; verify Smartlook project masking settings before enabling. On signup, Smartlook is identified with the lead's "Lead / Smartlook ID" shown in the dashboard, not their name or contact details. The dashboard stores activity separately from Smartlook. Events and visits begin only after the tracking function is deployed; historical activity cannot be reconstructed. Waitlist IPs are populated from recorded visits in the same session, including matching visits already stored before the signup. When no visit IP is available, the database tries the signup request's proxy headers. The IP remains empty if neither source provides a valid address. IP counts exclude requests where the platform did not supply a valid IP and may undercount people on shared networks. IP headers and anonymous activity can be spoofed, so these metrics are approximate, not proof of identity. Configure rate limiting and abuse protection for the public activity endpoint, establish retention and deletion procedures, and have legal counsel review disclosures and any required consent before enabling analytics or recordings.

## Campaign attribution

For an existing waitlist, run `supabase/migrate_utm.sql` in the Supabase SQL editor before deploying the updated site. New projects using `supabase/schema.sql` already include these fields.

Add campaign parameters to your ad links, for example `https://your-domain.com/?utm_source=instagram&utm_medium=paid_social&utm_campaign=launch&utm_content=ad_1`. The latest tagged visit in the same browser tab is saved for that tab's session, and its UTM values are stored with the signup. Untagged signups have empty fields. Check the `waitlist` table in Supabase to compare signup counts; ad impressions and ad-link clicks are not tracked here. Do not put personal information in UTM parameters.

## Deploy to GitHub Pages

1. In the GitHub repository, open Settings > Pages and select GitHub Actions as the source.
2. Under Settings > Secrets and variables > Actions, add repository secrets or variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. You can also add them to the `github-pages` environment. Use the project URL and publishable/anon key, never a secret or service role key. These values are included in the public site bundle.
3. Optionally add a repository variable named `VITE_APP_NAME` to change the displayed name. It defaults to Welkmeet.
4. Configure your custom domain in Settings > Pages, then point its DNS records to GitHub Pages. Enable Enforce HTTPS when available.
5. Push to `main` or run the Deploy to GitHub Pages workflow manually from the Actions tab. The site is built for the root of your custom domain.

The root-path build requires the custom domain to be configured. To use the default `https://no0b-master.github.io/welkmeet_preboarding/` address instead, change `SITE_BASE_PATH` in `.github/workflows/deploy.yml` to `/welkmeet_preboarding/`. Before launching, review the privacy policy and terms with your legal team, add a real privacy contact, configure abuse protection, and connect your domain.

## Meta and public links

Deploy `supabase/functions/waitlist-signup` using the Supabase CLI (`supabase functions deploy waitlist-signup`), set `META_PIXEL_ID` and `META_ACCESS_TOKEN` as Supabase Edge Function secrets, and set `VITE_META_PIXEL_ID` to the same pixel ID in GitHub Actions variables. The function uses Graph API v27.0, saves with the publishable role and RLS, and sends a deduplicated Lead event after saving. If the function is unavailable, the app saves directly to the waitlist and sends only the browser Lead event; server-side conversion tracking requires the function. Mismatched server credentials still block tracked signups when the function is available. Meta delivery is best-effort; failures are logged in Edge Function logs but not retried. Test browser and server deduplication in Meta Events Manager before launch. The access token must never be added to Vite or GitHub Pages variables.

The footer includes Welkmeet's Instagram, Facebook, TikTok, LinkedIn, X, and WhatsApp channel links by default. Set `VITE_INSTAGRAM_URL`, `VITE_FACEBOOK_URL`, `VITE_TIKTOK_URL`, `VITE_LINKEDIN_URL`, `VITE_X_URL`, or `VITE_WHATSAPP_CHANNEL_URL` as GitHub Actions variables to override them. The footer contact email is hello@welkmeet.com. The share links and static preview metadata use `https://welkmeet.com/`; update them if the domain changes. Review the claims in the FAQ and founder note, the actual verification process, group sizes, the host response time, WhatsApp messaging consent, Meta tracking and applicable privacy requirements before publishing. Replace generated photos with real meetup photos when available.

When confirmed, set `VITE_VERIFICATION_DETAILS`, `VITE_MEETUP_MIN`, `VITE_MEETUP_MAX`, and `VITE_HOST_RESPONSE_HOURS` as Actions variables. The verification and group-size FAQ entries are hidden until their details are provided; the host message omits the response time until configured.

Suggested manual host follow-up on WhatsApp: "Hi {first name}, it's the Welkmeet team 👋 Thanks for raising your hand to host. You'd be one of our first Circle Starters: the people who start small meetups in their area. What would you love to host: coffee, walks, games, sport, food, something else? And which area?" This site records host interest; it does not send WhatsApp messages automatically.