#!/usr/bin/env python3
"""Check what a visitor would not see until it is broken.

Every page exists in English (src/) and Spanish (src/es/), as plain HTML that
is written by hand. This script fails when:

  * a page has no pair in the other language, or their structure is different;
  * the header or the footer is not the same in all the pages of a language;
  * a link, an image or a font inside the site does not exist;
  * a page loads something from another site, or has an inline script or style
    (the Content-Security-Policy of src/_headers would block it);
  * canonical, hreflang or sitemap.xml do not match the address of the page;
  * security.txt is about to expire;
  * the ?v= of site.css or site.js is not the one of the file. Browsers keep
    these files for hours, and a new value makes them ask again.

  python3 scripts/check-site.py          check
  python3 scripts/check-site.py --fix    write the right ?v= in every page first
"""

import datetime
import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
SITE = "https://ferrumland.org"
LOADS = {"img": "src", "script": "src", "source": "srcset", "iframe": "src", "video": "src", "audio": "src"}

VERSIONED = ("/site.css", "/site.js")

errors = []


def digest(url):
    return hashlib.sha256((SRC / url[1:]).read_bytes()).hexdigest()[:10]


def fix():
    for path in SRC.rglob("*.html"):
        text = old = path.read_text(encoding="utf-8")
        for url in VERSIONED:
            text = re.sub(re.escape(url) + r"(\?v=\w*)?(?=\")", f"{url}?v={digest(url)}", text)
        if text != old:
            path.write_text(text, encoding="utf-8")


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.name = str(path.relative_to(SRC))
        self.text = path.read_text(encoding="utf-8")
        self.tags, self.links, self.ids, self.rel, self.alternate = [], [], set(), {}, {}
        self.feed(self.text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs.get("class"), attrs.get("id")))
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "a":
            self.links.append(attrs["href"])
        if tag in LOADS and attrs.get(LOADS[tag]):
            self.load(attrs[LOADS[tag]])
        if tag == "link":
            if attrs["rel"] == "alternate":
                self.alternate[attrs["hreflang"]] = attrs["href"]
            elif attrs["rel"] == "canonical":
                self.rel["canonical"] = attrs["href"]
            else:
                self.load(attrs["href"])
        if tag == "img" and not {"alt", "width", "height"} <= attrs.keys():
            self.error(f"image without alt, width or height: {attrs.get('src')}")
        if tag == "style" or "style" in attrs or (tag == "script" and "src" not in attrs):
            self.error(f"inline script or style in <{tag}>")

    def load(self, url):
        url, _, version = url.partition("?v=")
        if not url.startswith("/"):
            self.error(f"loads from another site: {url}")
        elif not (SRC / url[1:]).is_file():
            self.error(f"missing file: {url}")
        elif url in VERSIONED and version != digest(url):
            self.error(f"{url} has an old ?v=: run scripts/check-site.py --fix")

    def error(self, message):
        errors.append(f"{self.name}: {message}")

    def block(self, start, end):
        match = re.search(re.escape(start) + r".*?" + re.escape(end), self.text, re.S)
        # The link to the other language is different in each page.
        return re.sub(r'(class="lang" href=")[^"]*', r"\1", match.group()) if match else None


def address(name):
    return "/" + re.sub(r"(index)?\.html$", "", name)


def main():
    if "--fix" in sys.argv:
        fix()
    pages = {p.name: p for p in (Page(f) for f in sorted(SRC.rglob("*.html"))) if p.name != "404.html"}
    lost = Page(SRC / "404.html")
    by_address = {address(name): page for name, page in pages.items()}
    redirects = [line.split() for line in (SRC / "_redirects").read_text().splitlines() if line and line[0] != "#"]
    short = {source: target for source, target, _ in redirects}

    def check_link(page, link):
        if re.match(r"(https://|mailto:)", link):
            return
        path, _, anchor = link.partition("#")
        target = by_address.get(path) if path else page
        if target is None and path not in short and not (SRC / path[1:]).is_file():
            page.error(f"broken link: {link}")
        elif target and anchor and anchor not in target.ids:
            page.error(f"no such place in the page: {link}")

    for page in [*pages.values(), lost]:
        for link in page.links:
            check_link(page, link)
    for source, target in short.items():
        if target.startswith("/"):
            check_link(by_address["/"], target)

    for name, page in pages.items():
        if name.startswith("es/"):
            if name[3:] not in pages:
                page.error("no English page")
            continue
        pair = pages.get(f"es/{name}")
        if pair is None:
            page.error("no Spanish page")
            continue
        if page.tags != pair.tags:
            place = next((i for i, (a, b) in enumerate(zip(page.tags, pair.tags)) if a != b), "the end")
            page.error(f"the Spanish page has another structure, from tag {place}")
        expected = {"en": SITE + address(name), "es": SITE + address(pair.name), "x-default": SITE + address(name)}
        for version, own in ((page, expected["en"]), (pair, expected["es"])):
            if version.alternate != expected:
                version.error(f"wrong hreflang: {version.alternate}")
            if version.rel.get("canonical") != own:
                version.error(f"wrong canonical: {version.rel.get('canonical')}")

    for start, end in (('<header class="top">', "</header>"), ('<footer class="bottom">', "</footer>")):
        for home, group in (
            (pages["index.html"], [p for n, p in pages.items() if not n.startswith("es/")]),
            (pages["es/index.html"], [p for n, p in pages.items() if n.startswith("es/")]),
        ):
            for page in group:
                if page.block(start, end) != home.block(start, end):
                    page.error(f"{start} is not the one of {home.name}")

    listed = set(re.findall(r"<loc>(.*?)</loc>", (SRC / "sitemap.xml").read_text()))
    if listed != {SITE + a for a in by_address}:
        errors.append(f"sitemap.xml: {sorted(listed ^ {SITE + a for a in by_address})}")

    expires = re.search(r"^Expires: (.*?)T", (SRC / ".well-known/security.txt").read_text(), re.M).group(1)
    left = (datetime.date.fromisoformat(expires) - datetime.date.today()).days
    if left < 30:
        errors.append(f"security.txt: expires in {left} days, give it another year")

    for error in errors:
        print(f"::error::{error}")
    print(f"{len(pages) + 1} pages, {len(errors)} errors.")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
