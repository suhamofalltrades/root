# Suham Dutta — Portfolio & Field Notes

A zero-build personal portfolio with a 3D world, an editorial reader, and a
self-populating blog. Three.js and fonts are served from this folder. The blog
index scans `resources/blogs/*.html`.

## Explore

Use **WASD** or the arrow keys to move and **Space** to brake. **F** switches
between walking and the selected ride. On the bicycle, hold **S** after stopping to roll backward. Hold **Shift** to run on foot. In the
jet or drone, **Shift** climbs and **X** descends. Build speed on the airstrip
before lifting off in the jet.

Open **Garage (V)** to preview the everyday car, supercar, Batmobile, monster truck, jet,
drone, and bicycle. **Activities (G)** opens the bridge sprint, flight course,
and five trail stops. **Appearance (T)** controls the palette and weather.
Reader Mode includes the work index, sorting lab, contour study, and map.
Sound is enabled on the first interaction and can be muted in Appearance.

## Run

From the folder containing `server.js`:

```bash
npm start
# http://localhost:8765
# LAN: http://192.168.29.235:8765/blog
```

The server binds `0.0.0.0`, so other devices on the same LAN can open the LAN
URL. Replace `192.168.29.235` with the Debian host's current LAN address if it
changes. If another device cannot connect, confirm both machines are on the
same LAN and that the host firewall allows TCP `8765` (for example
`sudo ufw allow 8765/tcp` when UFW is active). If you replace files on a
running host, restart the server process so the new server code takes effect.

A zero-dependency Python equivalent:

```bash
python3 serve.py --port 8765 --host 0.0.0.0
```

Custom port:

```bash
PORT=8080 npm start
```

Requires Node 18+ (or Python 3.9+ for `serve.py`). No package installation is required. Validate the Node entrypoints with:

```bash
npm run check
```

Static hosts that cannot run the Node server should generate the fallback
manifest first:

```bash
npm run index:blogs
```

Then deploy the whole folder (the page falls back to
`resources/blogs/manifest.json` when `/api/blogs` is unavailable).

## Endpoints

- `GET /blog` or `/blog.html` — the blog index. Each card expands on tap/click.
- `GET /api/blogs` — JSON index scanned from `resources/blogs/` on every request.
  Shape: `{ count, generatedAt, posts: [{ id, title, excerpt, date, readTime, wordCount, tags, anim, sections, url, file }], warnings }`.
- `GET /api/health` — liveness check.

The individual reader pages live at `resources/blogs/<file>.html` and are linked
from each card's **Read full entry** action.

## Add a blog post

1. Copy `resources/blogs/_template.html`.
2. Name it `NNN-slug.html` (NNN is only for stable ordering/readability; newest
   date wins).
3. Edit the metadata and article:
   - `<title>` and `<h1>` — post title.
   - `<meta name="description">` — excerpt/card summary.
   - `<meta name="tags">` — comma-separated tags.
   - `<meta name="read-time">` — optional minutes read.
   - `<time datetime="YYYY-MM-DD">` — published date.
   - `<article class="post-body">` — body; `<h2>`/`<h3>` become the table of
     contents and the expand-panel section list.
4. Refresh `/blog`. With either server, the live endpoint picks the file up
   immediately. On a static host, run `npm run index:blogs`.

Do not name files `_template.html` or `README.html`; those are skipped. Keep
`data-anim="scan|pulse|sweep|drift"` for the card motif. The post body structure
is the same as the three placeholder entries.

## Before deploying

Replace the placeholder identity in `src/data/profile.js` and `src/data/socials.js`:

- `profile.contact.email` — `suham.dutta@example.com` currently.
- `profile.github.username` and `profile.github.profileUrl` — currently
  `your-username`.
- LinkedIn URL and any other social handles in `src/data/socials.js`.
- `profile.url` / canonical URL and the `og:url`, sitemap, and robots entries —
  currently `https://example.com`.
- `sitemap.xml` and `robots.txt` need the real deployed domain.

Reader Mode hides email and social links marked as placeholders.

## Implementation notes

- `scripts/blog-parser.mjs` reads metadata from the raw HTML (not the DOM), so
  the index works without a browser and can be used as a static fallback.
- `src/blog.js` fetches `/api/blogs` first, then the manifest; it renders cards
  and an expandable detail panel. Card animations are `scan`, `pulse`, `sweep`,
  and `drift`, with `prefers-reduced-motion` support.
- `server.js` is a zero-dependency static server with path traversal protection,
  security headers, and a CSP that allows self scripts, Google fonts, and the
  GitHub API; `/api/blogs` remains same-origin.
- The blog index and each reader page are plain HTML + ES modules; no framework
  or build step.