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
  src="https://cdn.jsdelivr.net/gh/cam862/regal-voice-cx-benchmark@v4/voice-cx-benchmark.js"
  integrity="sha384-mwkXylvXixALhJVUvK5VCPZtps8YcyqjFzi82rfPZ5mBAr8GqcAeUcuXr2Xv0lUq"
  crossorigin="anonymous"
  defer></script>
```

The bundle boots itself on `DOMContentLoaded`, or immediately if the document has
already finished parsing, so `defer` is safe.

## Releasing a new version

Use `./release.sh`:

```
./release.sh v2 /path/to/freshly/built/voice-cx-benchmark.js
```

It validates the new bundle (parses, mentions the mount id, isn't truncated),
commits and pushes it, tags it, waits for jsDelivr and checks the served bytes
hash to the expected value, points Webflow's registered script at the new tag,
and publishes to **staging only**. Production is never touched.

It refuses to move a tag that already exists, locally or on the remote. If
anything fails it stops before touching Webflow, so the live page keeps working.

The Webflow steps need an API token with custom-code write access, created at
Site settings → Apps & integrations → API access. Keep it out of this repo:

```
export WEBFLOW_API_TOKEN=$(security find-generic-password -s webflow-api -w)
```

Without the token the script still does everything up to and including the
jsDelivr check, then prints the URL, hash and version to apply by hand.

The rest of this section is what the script automates, for reference or if you
need to do it manually.

### Doing it by hand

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

4. Update the registered script in Webflow (see below) with the new URL and hash,
   then publish.

Don't move an existing tag to new bytes. jsDelivr caches tagged files
aggressively and permanently, so a moved tag can serve the old file to some
visitors and the new one to others — with one of the two failing the integrity
check.

## How this is wired into Webflow

Site `regal-voice-tonik` (regal.ai), page **Voice CX Benchmark** (`/voice-cx-benchmark`).
It is **not** a plain code embed — it is in two pieces:

1. **The page's one HTML embed** holds the mount `<div>` plus a scoped CSS reset
   (see below). The Ceros embed it replaced is kept in `webflow-backup/` for rollback.
2. **The script is a registered hosted script**, `VoiceCXBenchmark` (id
   `voicecxbenchmark`, version `1.0.0`), applied to that page's **footer**. Webflow
   stores the jsDelivr URL and the SRI hash there and renders the `integrity` and
   `crossorigin="anonymous"` attributes itself.

So a new bundle version means updating the **registered script**, not editing the
embed. Bumping only the git tag changes nothing on the site.

### Webflow custom-code API quirks

Three things cost time here, so they are written down:

1. `add_page_script` fails with `resource_not_found` on a page that has **no**
   custom-code block yet. `set_page_scripts` works and is safe when the page has
   no other scripts. Check with `get_page_scripts` first. Once the page has a
   script, `add_page_script` works normally and updates it in place.
2. **`update_registered_script` (PATCH `.../registered_scripts/hosted/<id>`)
   answers 404 "The registered script cannot be found"** for an id that `GET`
   returns happily. To ship a new version, **register it** instead: POST to
   `.../registered_scripts/hosted` with the same `displayName`. Webflow derives
   the script id from the display name, so the new version lands under the same
   id (`voicecxbenchmark`) rather than creating a second script.
3. **Registering a version does not move the page onto it.** The page pins an
   exact version number, so a release that only registers 2.0.0 leaves the page
   loading 1.0.0 and nothing visibly changes. Bump the page reference too, then
   read it back.

`release.sh` does 2 and 3 in that order and verifies the readback.

### Typography

Headlines are **Gibson Bold, ALL CAPS**, the brand headline face. The bundle does
not ship or embed the font: regal.ai loads it site-wide from Adobe Fonts (Typekit
kit `zao3tjl`, CSS family `canada-type-gibson`, weights up to 700), so the page
already has it and the bundle just names it. Inter is the fallback for any host
page without that kit.

That is a change of fact, not of taste. The bundle used to carry a comment saying
Gibson was "never web-licensed or self-hosted" — true of a local desktop font, but
the site has served it through Adobe Fonts all along.

Base64-embedding the `.woff` into the bundle was the other option and was rejected
on purpose: this repo is public and served over a public CDN, so that would
redistribute a licensed commercial font to anyone. Typekit serves it under Regal's
own licence instead.

### Provider marks

Each leaderboard row carries its provider's logo in white, in place of the colour
dot that used to sit there. The marks come from
[`@lobehub/icons-static-svg`](https://www.npmjs.com/package/@lobehub/icons-static-svg)
(MIT), a set built for AI model brands: single monochrome paths on a 24px viewBox,
`fill: currentColor`, so `.plogo` colours them all in one place. They are inlined,
not fetched, so the bundle stays self-contained. Six marks add ~5KB.

`PROV` has four groups, but **"Open Source" is three different makers**, so the
mark is keyed off the model name, not the provider:

| Rows | Mark |
|---|---|
| `openai` | `openai` |
| `gemini` | `gemini` |
| `anthropic` | `anthropic` |
| `DeepSeek *` | `deepseek` |
| `GLM *` | `zai` (Z.ai, formerly Zhipu, who make GLM) |
| `Kimi *` | `kimi` |

`logoKey()` does that matching and `logoHtml()` renders it; the legend under the
table is built from the same map at runtime, so the SVGs appear once in the file.
Any row that matched nothing would get an empty, correctly sized slot rather than
a broken layout — at v4 every one of the 45 models matches.

Two marks were rejected on legibility, checked by rendering them at 14/16/18/20px:
`chatglm` and `zhipu` both turn to mush below about 28px, which is well above the
16px these sit at. `zai` is a clean single letterform and reads at 14px.

`MODELCOLOR` (a per-model palette) and the `--p-*` provider colours are now unused.
They are kept rather than deleted: they are generated data (`genpal.py`) and the
obvious thing to restore if the swatches ever come back.

Everything else is **Inter**. The bundle previously set labels, table headers,
ranks and stats in IBM Plex Mono; mono faces are off-brand for labels and stats,
so those moved to Inter with `font-variant-numeric: tabular-nums` where figures
need to line up. Letter spacing is 0 everywhere. The Google Fonts request no
longer asks for Poppins or IBM Plex Mono.

### The scoped CSS reset

Webflow's own stylesheets define bare tag rules — `a { font-size: 1rem; line-height: 1 }`,
`p { line-height: 1.4 }`, `label { font-weight: 700; margin-bottom: 5px }`,
`h2 { line-height: 1.15 }` — and these were overriding type inside the embed, so the
dashboard rendered with the wrong line heights, 16px links and bold labels.

The embed carries a reset that neutralises exactly those properties. It is written with
`:where(#voice-cx-benchmark)` so it stays at *tag-level* specificity: high enough to beat
Webflow's bare tag rules, low enough that the bundle's own class rules still win.
**Do not raise its specificity** (e.g. to `#voice-cx-benchmark a`) — that would start
overriding the bundle's intended sizes instead.

## Known issue: the bundle's CSS is not scoped

The bundle injects 226 CSS rules into the host page and **202 of them are unscoped** —
`.wrap`, `.eyebrow`, `.lede`, `.tile`, `.controls`, `.search`, `.card`, `.row` and a bare
`h1` selector, among others. The file's own header comment says "nothing outside the mount
element is touched", and that is not true today.

On `/voice-cx-benchmark` this currently causes no visible damage: nothing outside the embed
on that page uses those class names and the page has no `h1` of its own outside the mount.
But it is latent — adding an `h1`, or any element with a class like `.card` or `.wrap`, to
that page would have it silently restyled by the dashboard.

The real fix is in the build (`bundle.py`): prefix every selector in the injected CSS with
`#voice-cx-benchmark`. That would also remove the need for the reset above, since the
raised specificity would beat Webflow's bare tag rules on its own.

## Still living in the Webflow embed

One dashboard style is still patched in at the embed rather than in the bundle:

```css
#voice-cx-benchmark .sechead:not(:first-child) { margin-top: 38px; }
```

It gives sections 03 and 04 the same 52px of air as 02 (the container is a flex
column with `gap:14px`, and flex gaps add while margins never collapse, so 14 + 38
= 52). It belongs in the bundle's own CSS; it did not make it into v2.

## The blog experience (`blog/`)

`blog/` holds the Ceros flex export of the experience embedded on
[/how-we-built-the-voice-cx-benchmark](https://www.regal.ai/how-we-built-the-voice-cx-benchmark),
served from **GitHub Pages** at:

```
https://cam862.github.io/regal-voice-cx-benchmark/blog/index.html
```

That page's Webflow embed points at it, replacing
`https://regal-ai.ceros.site/voice-cx-benchmark`. The original embed is in
`webflow-backup/ceros-embed-blog-original.html`.

This one could **not** go on jsDelivr. jsDelivr serves `.html` as
`content-type: text/plain` with `x-content-type-options: nosniff`, so the browser
renders the export as source rather than as a page. Pages serves it as `text/html`,
gets every asset MIME type right, and sets no `X-Frame-Options`, so it can be framed.

`.nojekyll` at the repo root stops Pages running the export through Jekyll.

Note `index.html` and `page-1.html` are byte-identical, but `index.html` references
`page-1.html`, so both are needed. Don't prune the duplicate.

### This is still Ceros' runtime

The export is not a rebuild — it ships ~2.6MB of Ceros' own SDK
(`flex-client.js`, `flex-experience-sdk.js`, `flex-ssr.js`), and the experience
runs on it. Self-hosting changes where it is served from, not what it is.

It **did** also report to Ceros. As exported, `index.html` carried:

```
"cerosAnalytics":{"enabled":true,"cerosEndpointUrl":"https://api.ceros.com/a"}
```

and that fired a `GET https://api.ceros.com/a` on every page load — confirmed in the
network log before the change. `enabled` is now `false` in both `index.html` and
`page-1.html`, and a reload of the same page with the same scrolling produces no
request to Ceros at all.

That is the only edit made to the export. The runtime scripts that read this key are
untouched, and `googleAnalytics` is deliberately left enabled, so Regal's own GA and
Clarity tracking still work.

If you ever re-export from Ceros, this change will not carry over — the new export
will arrive with `enabled":true` again. Re-apply it before publishing.

If the goal is to be off Ceros entirely, this experience needs rebuilding the way
`voice-cx-benchmark.js` was — as our own self-contained bundle.

## Public repo

This repo is public because jsDelivr only serves public repositories. It contains
the full benchmark data set (all models and metrics) that the dashboard displays.
That data is published on the Regal site anyway, but a public repo is a wider
distribution than a page on the site.
