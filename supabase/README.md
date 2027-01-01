# Application submission setup

The browser sends the form and optional images to the Supabase Edge Function. The function uploads images to the private `idea-application-images` bucket, creates private links that expire after 30 days, and sends the application details and links through Web3Forms.

## Required accounts and configuration

1. Create a Supabase project and a Web3Forms access key for the inbox that should receive applications.
2. Edit `form-config.js` with the deployed function URL (`https://<project-ref>.supabase.co/functions/v1/submit-application`). This URL is public.
3. Link this folder to the Supabase project, then apply the private bucket migration with `supabase db push`.
4. In Supabase's Edge Function secrets, set:
   - `WEB3FORMS_ACCESS_KEY` to the Web3Forms access key.
   - `ALLOWED_ORIGINS` to the exact site origin(s), comma-separated (for example `https://example.com,http://localhost:5500`).
5. Deploy `submit-application` with the Supabase CLI. The function's JWT verification is disabled because it is a public form endpoint; it checks allowed origins, validates fields and files, and uses a honeypot to reduce spam.
6. Serve the site over HTTP/HTTPS, not `file://`. Submit a test application with placeholder details and confirm it arrives in the verified Web3Forms inbox.

The function uses Supabase's built-in server-only secret key; do not copy it into the site. Keep the Web3Forms access key in Supabase's function secrets only. Never put it in `form-config.js` or browser code. The honeypot is basic spam protection, not a guarantee against automated submissions. Uploaded objects stay private in Supabase until deleted; signed links in notification emails expire after 30 days.
