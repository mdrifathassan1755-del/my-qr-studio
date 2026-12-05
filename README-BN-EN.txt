MY QR STUDIO — UPDATED DEPLOYMENT PACKAGE

WHAT IS INCLUDED
- Responsive My QR Studio page builder (Bangla interface)
- Supabase email login and registration
- New registrations receive pending status until Master Admin approval
- Approved users can create, edit, view and delete their own QR pages
- Public QR pages work without visitor login
- Multiple image uploads to Supabase Storage
- WhatsApp, Facebook, Telegram and custom website links
- QR PNG download button
- Master Admin dashboard: view User email/role/status and QR counts; approve, suspend and remove users; create approved users
- Admin-only server endpoint for User listing; User removal also attempts to remove their uploaded QR images
- Row Level Security policies and server-side Admin functions
- Netlify deployment configuration and SEO starter files

IMPORTANT BEFORE DEPLOYING
1. In Supabase SQL Editor, run supabase/MIGRATE-AND-RUN.sql. This is a migration for the existing project where the original schema.sql has already been run. If setting up a brand-new project, run schema.sql first, then MIGRATE-AND-RUN.sql.
2. In Supabase Authentication > URL Configuration, set Site URL to https://inquisitive-marzipan-39a62e.netlify.app and add that URL to Redirect URLs.
3. In Netlify, deploy the contents of this folder (the folder containing netlify.toml). Do not upload only index.html.
4. In Netlify Site configuration > Environment variables, add:
   SUPABASE_URL = https://srncqbptijxdjlxeegza.supabase.co
   SUPABASE_SERVICE_ROLE_KEY = [copy the service_role/secret key privately from Supabase]
   The service role key must ONLY be stored in Netlify environment variables. Never paste it into ChatGPT, HTML, app.js, or the public Supabase config.
5. Make sure these are configured as Site environment variables available to Functions (not only as App Builder/agent secrets), with Functions scope enabled. Trigger a fresh Netlify deploy after setting or changing environment variables.
6. Sign in with the existing Admin account. The existing Admin profile should remain role=admin and status=approved. Check the profile UUID in Supabase if the dashboard does not show Master Admin.
7. Test registration with a separate email. It should show pending until Admin approves it.

USER FLOW
- A visitor scans a published QR page and can view it without logging in.
- A creator registers, confirms email if email confirmation is enabled, and waits for Admin approval.
- Once approved, the creator can create and manage only their own QR pages.
- Admin can create accounts or approve/suspend/remove ordinary User accounts. Admin-created accounts are email-confirmed by the server function and can sign in with the temporary password set by Admin.

CONTACT NUMBER
The site footer contact number has not been supplied yet. Add your chosen public contact number before inviting users. Do not publish a private number unless you intend it to be public.

SECURITY NOTES
- The browser contains only the Supabase project URL and publishable key. This key is designed for browser use with RLS.
- Admin create/delete/moderation actions verify the caller's session and Admin role on Netlify Functions.
- Keep SUPABASE_SERVICE_ROLE_KEY private in Netlify. Never put it in the ZIP's public files.
- Public QR images are intentionally readable by anyone who has the image URL because QR pages are public. Do not upload private photos.

KNOWN LIMITATIONS / TESTING
- This package has not been deployed to your Netlify site or connected live to your Supabase project by ChatGPT. The JavaScript syntax, HTML parsing, ZIP integrity, and static endpoint checks were run locally; live authentication, database, storage, and browser download tests still require deployment and a real sign-in.
- Email delivery depends on your Supabase Auth email settings.
- Google indexing is not guaranteed; verify the sitemap in Google Search Console after deployment.
- QR image upload limit: 5 MB per image, maximum 12 images selected in the interface.
- For production, enable a custom SMTP provider in Supabase and configure backups/rate limits.
