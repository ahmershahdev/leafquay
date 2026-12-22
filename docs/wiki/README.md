# Wiki sources

The [GitHub wiki](https://github.com/ahmershahdev/leafquay/wiki) uses the project guides in this repository. Edit the source guides, then use `scripts/publish-wiki.ps1` to preview changes. Pass `-Push` to publish to the wiki repository. The script copies only the mapped pages and artwork and rewrites relative links for the wiki. Regenerate the gallery with `node scripts/screenshots.js` after visual changes.
