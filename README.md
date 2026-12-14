# Balkan Recycling Center – website

Static site with two sections on one domain (https://www.balkanrecyclingcenter.com):

- **Recycling** – Home, For recovery organisations (OO), For importers/producers, Streams & capacity, Trust & documents, Contact.
- **ЖП терминал Военна рампа** (`src/pages/zhp-terminal/`) – the rail terminal for bulk cargo: overview, transshipment, storage, scales, cargo types and an inquiry form. It uses the amber accent (`theme-terminal`).

A bar at the top of every page switches between the two sections.

## Structure

- `src/pages/**/*.html` – page content; sub-folders become URL paths (`zhp-terminal/kantari.html` → `/zhp-terminal/kantari`). Each file starts with a `<!-- page: {...} -->` comment holding the title, the active nav item and the description, plus optional `section`, `image`, `terminal` and `service` keys (see `build.mjs`).
- Internal links are root-absolute clean URLs (`/oo`, `/zhp-terminal/zapitvane`, `/images/...`), as Vercel serves them with `cleanUrls`.
- `src/partials/` – shared header and footer.
- `src/layout.html` – the HTML shell every page is wrapped in.
- `src/styles.css` – all styles. Colors are the BRC design-system tokens, kept as CSS variables in `:root`.
- `build.mjs` – assembles the pages into `dist/` (no dependencies). It also writes `sitemap.xml`, `robots.txt`, canonical and Open Graph tags, and JSON-LD (Organization, the terminal's LocalBusiness, Service, and FAQPage built from each page's FAQ).
- `serve.mjs` – local static server with clean URLs.
- `docs/plan-zhp-terminal.md` – the plan for the rail terminal section and its promotion.

## Commands

```sh
npm run build   # writes dist/
npm run serve   # builds, then serves dist/ at http://localhost:8080
```

Text in `[square brackets]` is placeholder copy still to be filled in (names, hours, phone numbers, certificates).
The forms are not connected to a backend yet.
