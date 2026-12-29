# Supabase deployment

The three map feeds run as public read-only Edge Functions. The frontend calls the project configured in view/connection.js. No Seoul API secret is included in browser files.

Deploy from the repository root after signing into Supabase CLI.

~~~powershell
npx supabase login
npx supabase secrets set --project-ref hbvzouvjissprfzsiqtw --env-file backend/.env
npx supabase functions deploy road-traffic --project-ref hbvzouvjissprfzsiqtw
npx supabase functions deploy parked-cars --project-ref hbvzouvjissprfzsiqtw
npx supabase functions deploy subway-arrivals --project-ref hbvzouvjissprfzsiqtw
~~~

Before uploading secrets, ensure backend/.env contains only secrets intended for this Supabase project. SEOUL_SUBWAY_API_KEY is required for subway arrivals. You can also set this secret in the Supabase dashboard under Edge Functions / Secrets.

GitHub Pages can serve the frontend after deployment. Road speeds refresh every 180 seconds, parking every 60 seconds, subway every 20 seconds. Functions cache successful responses in memory for the same durations. Separate function instances may each fetch upstream independently. These public endpoints consume upstream quotas, so monitor function traffic and Seoul API usage.

TOPIS and parking responses depend on the upstream website formats. Seoul API key permissions and connectivity from the deployed Supabase region must be verified after deployment.

The local FastAPI server remains available for forecasts and development, but the map feeds now use Supabase Edge Functions.
