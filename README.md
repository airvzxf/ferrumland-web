# ferrumland.org

The site of [Ferrumland](https://github.com/airvzxf/ferrumland), a free and open
source multiplayer voxel RPG based on [Veloren](https://veloren.net).

The page goes down the floating island of the logo: the snowy peak, the green
land, the rock with its dungeons and, at the bottom, the forge.

## How it works

- `src/` is the site, as it is published: plain HTML, one CSS file and one small
  script. There is no build step, and nothing is loaded from other sites.
- Every push to `main` goes live on <https://ferrumland.org>: Cloudflare Pages
  publishes `src/`. Any other branch gets a preview of its own.
- Every page exists in English (`src/`) and in Spanish (`src/es/`). Change both:
  the checks compare them.
- `src/_headers` has the security headers, and `src/_redirects` the short
  addresses for videos and chats, such as `ferrumland.org/youtube`.

## Work on it

You need Node.js (the version in `.nvmrc`) and Python 3.

```sh
npm ci
npm run serve        # http://127.0.0.1:8790, with the same headers as the real site
npm run check        # pages, languages, links inside the site, and formatting
npx playwright install chromium
npm test             # in a browser: errors, accessibility, widths, short addresses
python3 scripts/check-links.py   # links to other sites
```

Things that a new version should not forget:

- After a change in `site.css` or `site.js`, run `python3 scripts/check-site.py --fix`:
  browsers keep the old file for hours, and the new `?v=` makes them ask again.
- Privacy and terms carry a date: change it when the text changes.
- Fonts are cached for a year: a new version of one needs a new file name.
- `src/.well-known/security.txt` expires every year. The checks say so a month
  before.
- After publishing a version of the game, run `npm run releases` and merge the
  change: it writes the version, its files and the table of versions in both home
  pages. If nobody does, `links.yml` fails on Monday. Until then the page offers the
  version before, which still works.

## License

The code is under the [GNU AGPL 3](LICENSE) or later. The pictures and the icons
come from the game and are under the GNU GPL 3 or later. The fonts are under the
SIL Open Font License, in `src/fonts/`. The page
[Credits](https://ferrumland.org/credits) says who made each thing.
