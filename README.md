# Suham — personal website

Static GitHub Pages site with a Supabase-backed URL shortcut manager.

## Shortcut system

- `/w/{slug}` looks up a shortcut in the Supabase `public.shortcuts` table and redirects.
- `/w/admin` opens the management dashboard.
- Existing `/web/{slug}` URLs also resolve, including `/web/admin`.
- Admin login uses the Supabase Auth user created manually in the project.
- Shortcut changes are written directly to Supabase; no GitHub redeployment is needed.

## Supabase configuration

The browser client is configured in `assets/js/supabase.js` with the project URL and publishable key. A publishable key is intended for frontend use; never put a Supabase secret/service-role key in this repository.

The `shortcuts` table must contain:
- `id` uuid primary key
- `slug` text unique not null
- `destination` text not null
- `created_at` timestamptz

Enable RLS. Public read access is needed for redirect lookups. Insert, update and delete policies must restrict authenticated writes to the admin user's `auth.uid()`.

## GitHub Pages

Publish from the `main` branch and repository root. Set the custom domain in GitHub Pages. The root-level `404.html` handles `/w/{slug}` and forwards the slug to `web.html`.

This setup assumes the site is hosted at the domain root, not a repository subpath.

## Other site files

- `index.html`: root redirect
- `portfolio.html`: compatibility redirect to `/portfolio/`
- `portfolio/`: interactive portfolio with its own assets and local servers
- `/blog/`: entry point for the portfolio journal at `/portfolio/blog.html`

GitHub Pages serves the journal from
`portfolio/resources/blogs/manifest.json`. After adding or editing a post, run
`cd portfolio && npm run index:blogs` and commit the regenerated manifest.
Run `npm run check` from the same directory to check the portfolio modules.
- `404.html`: GitHub Pages fallback router
- `coming-soon.html`: future app placeholder
