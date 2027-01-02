# Star-chart

Dynamic, GitHub-native SVG star history chart for **[DP-Hridayan/aShellYou](https://github.com/DP-Hridayan/aShellYou)** — served at `https://stars.ashellyou.com` via Vercel serverless functions.

<picture>
  <source media="(prefers-color-scheme: dark)"
    srcset="https://stars.ashellyou.com?theme=dark">
  <img alt="Star History"
    src="https://stars.ashellyou.com">
</picture>

## Usage

Drop this into `README.md` to automatically switch between light and dark themes:

```html
<picture>
  <source media="(prefers-color-scheme: dark)"
    srcset="https://stars.ashellyou.com?theme=dark">
  <img alt="Star History"
    src="https://stars.ashellyou.com">
</picture>
```

Or use a single theme in Markdown:

```markdown
![Star History](https://stars.ashellyou.com)
![Star History](https://stars.ashellyou.com?theme=dark)
```

## URL Formats

| Format | Example |
|---|---|
| Light theme (default) | `https://stars.ashellyou.com` |
| Dark theme | `https://stars.ashellyou.com?theme=dark` |
| Cache-busted | `https://stars.ashellyou.com?theme=dark&v=2` |
| Legacy path (`308` redirect to `/`) | `https://stars.ashellyou.com/DP-Hridayan/aShellYou` |

This instance only serves `DP-Hridayan/aShellYou`: other `/:owner/:repo` paths return `404`, and passing a different `?repo=` value returns `403`.

### Query Parameters

| Parameter | Values | Description |
|---|---|---|
| `theme` | `light` (default), `dark` | Color palette matching GitHub light/dark mode |
| `v` | any string | Optional cache-busting parameter (e.g. `?v=2`) |

## Features

- **Age-scaled API usage** — Uses GitHub's aggregate `GET /repos/{owner}/{repo}/stargazers/history` endpoint (30 weeks/page, up to 100 pages, batched concurrency of 10), so request count scales with repository age rather than total stars (~6 requests instead of ~31+, with no 40,000-star cap).
- **Time-proportional X-axis** — Plots each bucket at its actual latest star date so partial weeks, months, or quarters never flatline across the full period.
- **Smooth curve** — Uses Fritsch–Carlson monotone cubic Hermite interpolation (no overshoot or staircase plateaus).
- **Accurate milestone markers** — Solves the exact crossing point on the rendered curve for each milestone badge, with collision avoidance and edge clamping.
- **Clean GitHub-native design** — Dedicated header with date range, live star count, and 30-day growth delta; auto-scaled Y-axis ticks; dashed gridlines; ringed endpoint dot; crisp `1px` border; `prefers-reduced-motion` support; and XML-escaped labels.
- **Adaptive bucketing** — Groups by week (`< 90d`), month (`< 1y` / `< 3y`), or quarter (`≥ 3y`), with full 4-digit month/year ticks and subtle year guides on longer spans.
- **Caching & CORS** — Responds with `Cache-Control: public, max-age=21600, stale-while-revalidate=86400` (6h fresh, 24h stale-while-revalidate) and `Access-Control-Allow-Origin: *`.

## Deployment on Vercel

1. Import this repository into [Vercel](https://vercel.com).
2. *(Optional, recommended)* Set **`GITHUB_TOKEN`** in Vercel environment variables for the 5,000 req/hr rate limit instead of the unauthenticated 60 req/hr limit (no private scopes needed — `/stargazers/history` requires only public `metadata: read`).
3. Deploy — `package.json` targets Node.js `24.x`, and `vercel.json` configures function limits (`256 MB` memory, `30s` max duration), root rewrite, legacy redirect, and CORS headers.

## Project Structure

```text
api/
  stars.js                 # Vercel serverless handler (locked to DP-Hridayan/aShellYou)
src/
  chart/
    bucketing.js           # Adaptive date bucketing & 30d delta
    milestones.js          # Milestone threshold calculation
    svg/
      generator.js         # SVG layout, header, axes, markers
      theme.js             # Light & dark GitHub-native palettes
      utils.js             # Nice Y scale, monotone spline, XML escape
  github/
    client.js              # GitHub REST API helper (returns data + headers)
    stargazers.js          # Weekly aggregate /stargazers/history fetcher
package.json
vercel.json                # Function config, root rewrite, redirect & CORS
```
