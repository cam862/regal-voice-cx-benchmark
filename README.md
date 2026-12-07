# Regal Voice CX Benchmark

Self-contained JavaScript bundle that renders the Voice CX Benchmark dashboard
(leaderboard + model explorer). Hosted here so Webflow can load it from jsDelivr
instead of embedding it through Ceros.

Everything the dashboard needs — styles, markup, data and Chart.js — is inside
the single file. It writes only inside its mount element and does not touch the
rest of the page.

## Embedding

Put the mount element on the page:

```html
<div id="voice-cx-benchmark"></div>
```

Then load the bundle after it. Use a version tag, never `@main`: jsDelivr caches
`main` for up to 12 hours, so you can't tell whether a data refresh has gone live.

```html
<script
  src="https://cdn.jsdelivr.net/gh/cam862/regal-voice-cx-benchmark@v1/voice-cx-benchmark.js"
  integrity="sha384-GzxjQ/aUsmWsQ50bmONXLesNmut1WTZEeabpSx0+7dndpUE6FHFQ+1g9AIJawddU"
  crossorigin="anonymous"
  defer></script>
```

The bundle boots itself on `DOMContentLoaded`, or immediately if the document has
already finished parsing, so `defer` is safe.

## Releasing a new version

The integrity hash is tied to the exact bytes of the file. Any change to the data
or the dashboard means a new tag **and** a new hash, and Webflow has to be updated
with both — a stale `integrity` value will cause the browser to refuse the script
and the dashboard will silently not render.

1. Replace `voice-cx-benchmark.js` and commit.
2. Tag the new version and push the tag:

   ```
   git tag v2 && git push origin v2
   ```

3. Recompute the hash:

   ```
   echo "sha384-$(openssl dgst -sha384 -binary voice-cx-benchmark.js | openssl base64 -A)"
   ```

4. Update both the `@v1` → `@v2` in the URL and the `integrity` value on the
   Webflow page, then publish.

Don't move an existing tag to new bytes. jsDelivr caches tagged files
aggressively and permanently, so a moved tag can serve the old file to some
visitors and the new one to others — with one of the two failing the integrity
check.

## Public repo

This repo is public because jsDelivr only serves public repositories. It contains
the full benchmark data set (all models and metrics) that the dashboard displays.
That data is published on the Regal site anyway, but a public repo is a wider
distribution than a page on the site.
