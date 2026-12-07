# Suham Dutta — personal site

A static, GitHub Pages-compatible portfolio for `suham.is-cool.dev`.

## Structure

- `index.html` redirects `/` to `portfolio.html`.
- `portfolio.html` is the portfolio.
- `web.html` resolves `/web/{shortcut}` paths.
- `404.html` is the GitHub Pages fallback router for nested paths.
- `assets/js/routes.js` contains shortcut destinations.
- `assets/css/style.css` contains the visual system.
- `coming-soon.html` is a temporary destination for future apps.

## Before publishing

1. Replace `assets/images/profile-placeholder.svg` by adding your portrait as `assets/images/profile.jpg`. The portrait is displayed as a circle.
2. In `portfolio.html`, replace `YOUR_GITHUB`, `YOUR_LINKEDIN`, and `YOUR_EMAIL@example.com`.
3. Update the sample project descriptions and links to match your real projects.
4. In `assets/js/routes.js`, add shortcut entries, e.g. `"gh": "https://github.com/yourname"`.
5. If you use a repository project site rather than a user site, adjust the `base` path in `404.html` to your repository path.

## GitHub Pages

1. Push these files to the repository.
2. In Settings → Pages, publish from the `main` branch and `/ (root)`.
3. Set the custom domain to `suham.is-cool.dev`.
4. Configure the DNS records requested by GitHub Pages in Open Domains.
5. Enable HTTPS once GitHub has verified the domain.

GitHub Pages serves `404.html` for unknown paths. This file redirects known application routes to their static HTML entry points. The `/web/{slug}` route passes the slug to `web.html` as a query parameter.

## Adding future apps

When ready to build `/search`, `/books`, etc.:

- Add the relevant HTML entry file (for example `search.html`).
- Update the route map in `404.html` to send `/search` to `search.html`.
- Add the app's own CSS and JS under `assets/`.
- Keep shared colours and typography in `style.css`.
