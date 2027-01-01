# Star-chart

Dynamic, GitHub-native SVG star history charts for any public GitHub repository — powered by Vercel serverless functions.

<picture>
  <source media="(prefers-color-scheme: dark)"
    srcset="https://stars.ashellyou.com/DP-Hridayan/aShellYou?theme=dark">
  <img alt="Star History"
    src="https://stars.ashellyou.com/DP-Hridayan/aShellYou">
</picture>

## Usage

Drop this into your repository's `README.md` to automatically switch between light and dark themes:

```html
<picture>
  <source media="(prefers-color-scheme: dark)"
    srcset="https://stars.ashellyou.com/owner/repo?theme=dark">
  <img alt="Star History"
    src="https://stars.ashellyou.com/owner/repo">
</picture>
```

Or use a single theme in Markdown:

```markdown
![Star History](https://stars.ashellyou.com/owner/repo)
![Star History](https://stars.ashellyou.com/owner/repo?theme=dark)
```

> **Tip:** Both `https://stars.ashellyou.com` and `https://star-chart-xi.vercel.app` serve the same API if you prefer a neutral domain for other repositories.

## URL Formats

| Format | Example |
|---|---|
| Clean path (light, default) | `https://stars.ashellyou.com/DP-Hridayan/aShellYou` |
| Clean path (dark) | `https://stars.ashellyou.com/DP-Hridayan/aShellYou?theme=dark` |
| Query parameter | `https://stars.ashellyou.com/?repo=DP-Hridayan/aShellYou&theme=dark` |
| API route | `https://stars.ashellyou.com/api/stars?repo=DP-Hridayan/aShellYou&theme=light` |

### Query Parameters

| Parameter | Values | Description |
|---|---|---|
| `repo` | `owner/repo` | Required when not using the `/<owner>/<repo>` path |
| `theme` | `light` (default), `dark` | Color palette matching GitHub light/dark mode |
| `v` | any string | Optional cache-busting parameter (e.g. `?v=2`) |

## Features

- **Time-proportional X-axis** — Plots each bucket at its actual latest star date so partial weeks, months, or quarters never flatline across the full period.
- **Smooth curve** — Uses Fritsch–Carlson monotone cubic Hermite interpolation (no overshoot or staircase plateaus).
- **Accurate milestone markers** — Solves the exact crossing point on the rendered curve for each milestone badge, with collision avoidance and edge clamping.
- **Clean GitHub-native design** — Dedicated header with date range, live star count, and 30-day growth delta; auto-scaled Y-axis ticks; dashed gridlines; ringed endpoint dot; crisp `1px` border; `prefers-reduced-motion` support; and XML-escaped labels.
- **Adaptive bucketing** — Groups by week (`< 90d`), month (`< 1y` / `< 3y`), or quarter (`≥ 3y`), with full 4-digit month/year ticks and subtle year guides on longer spans.
- **Caching & CORS** — Responds with `Cache-Control: public, max-age=21600, stale-while-revalidate=86400` (6h fresh, 24h stale-while-revalidate) and `Access-Control-Allow-Origin: *`.

## Self-Hosting on Vercel

1. Fork or clone this repository and import it into [Vercel](https://vercel.com).
2. Add the **`GITHUB_TOKEN`** environment variable in your Vercel project settings (a GitHub token with read access to public repositories; used to fetch stargazer timestamps without hitting unauthenticated rate limits).
3. Deploy — `package.json` targets Node.js `24.x`, and `vercel.json` configures function limits (`256 MB` memory, `30s` max duration), clean URL rewrites, and CORS headers.

> Note: Charts fetch stargazer history in pages of 100 from the GitHub REST API (`application/vnd.github.star+json`).

## Project Structure

```text
api/
  stars.js                 # Vercel serverless handler
src/
  chart/
    bucketing.js           # Adaptive date bucketing & 30d delta
    milestones.js          # Milestone threshold calculation
    svg/
      generator.js         # SVG layout, header, axes, markers
      theme.js             # Light & dark GitHub-native palettes
      utils.js             # Nice Y scale, monotone spline, XML escape
  github/
    client.js              # GitHub REST API helper
    stargazers.js          # Paginated stargazer timestamp fetcher
package.json
vercel.json                # Function config, clean rewrites & CORS
```
