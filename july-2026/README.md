## Opening this experience in a browser

**Do not double-click `index.html` or open it from your computer’s file system.** The experience is built to load its styles and scripts as separate files. When you open a page from disk, browsers treat that as a special “local file” context and often **block** those loads for security reasons—you may see errors about CORS, failed requests, or a blank or broken page.

**Host the experience on a web server** (served over `http://` or `https://`) and open `index.html` from there—it will work on its own. Alternatively, **use the embed snippets below** to show the experience inside another webpage.

---

## Full Height Embed

This option scrolls naturally with your parent page without additional scrollbars.

```html
<div data-flex-width="100%" data-flex-height="auto" data-ceros-experience="index.html"></div>
<script src="assets/scripts/embed_v1.js"></script>
```

## Scrolling Embed

Displays your content in a viewport with internal scrollbars.

```html
<div data-flex-width="100%" data-flex-height="800px" data-ceros-experience="index.html"></div>
<script src="assets/scripts/embed_v1.js"></script>
```
