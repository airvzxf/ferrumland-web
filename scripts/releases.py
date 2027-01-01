#!/usr/bin/env python3
"""Write the downloads of the home page from the releases on GitHub.

The page asks GitHub for nothing when somebody opens it, so the version, the
files and their sizes are in the HTML, between two comments. Run this after
publishing a release, with `npm run releases`, which also formats the pages.

  python3 scripts/releases.py            write them in src/ and src/es/
  python3 scripts/releases.py --check    fail if the pages do not have them

GITHUB_TOKEN is optional: with it, GitHub accepts more requests.
"""

import datetime
import html
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
REPOSITORY = "airvzxf/ferrumland"
RELEASES = f"https://github.com/{REPOSITORY}/releases"
START, END = "<!-- releases: scripts/releases.py writes this part -->", "<!-- /releases -->"
# The table shows the newest ones, and links to the rest.
ROWS = 10

# The name of each system for site.js, and how its file ends. All the files start
# with the name of the game and the version.
FILES = {
    "windows": "-windows-x86_64.zip",
    "macos": "-macos.dmg",
    "linux": "-linux-x86_64.tar.xz",
    "linux-arm": "-linux-aarch64.tar.xz",
}

SUMS = "SHA256SUMS.txt"

ENGLISH = {
    "months": "January February March April May June July August September October November December".split(),
    "date": "{day} {month} {year}",
    "systems": {
        "windows": ("Windows", "Windows 10 or later, 64 bits"),
        "macos": ("macOS", "macOS 11 or later, Apple silicon and Intel"),
        "linux": ("Linux", "Most computers, x86_64"),
        "linux-arm": ("Linux on ARM", "ARM computers, aarch64"),
    },
    "download": "Download for {}",
    "phone": "Ferrumland is for PC and Mac, not for phones or tablets. Open this page there, or choose the file here.",
    "choose": "Choose your system",
    "others": "Other systems",
    "sums": "SHA-256 sums",
    "more": "See more versions",
    "columns": ("Version", "Download", "Changes"),
    "changes": "What changed",
    "all": "All the versions on GitHub",
}

SPANISH = {
    "months": "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(),
    "date": "{day} de {month} de {year}",
    "systems": {
        "windows": ("Windows", "Windows 10 o posterior, 64 bits"),
        "macos": ("macOS", "macOS 11 o posterior, Apple silicon e Intel"),
        "linux": ("Linux", "Casi todas las PC, x86_64"),
        "linux-arm": ("Linux en ARM", "Equipos con ARM, aarch64"),
    },
    "download": "Descargar para {}",
    "phone": "Ferrumland es para PC y Mac, no para teléfonos ni tabletas. Abre esta página ahí, o elige aquí el archivo.",
    "choose": "Elige tu sistema",
    "others": "Otros sistemas",
    "sums": "Sumas SHA-256",
    "more": "Ver más versiones",
    "columns": ("Versión", "Descargar", "Cambios"),
    "changes": "Qué cambió",
    "all": "Todas las versiones en GitHub",
}

PAGES = {"index.html": ENGLISH, "es/index.html": SPANISH}


def number(release):
    return tuple(int(part) for part in release["tag_name"][1:].split("."))


def published():
    """The releases that everybody can see, the newest version first."""
    request = urllib.request.Request(f"https://api.github.com/repos/{REPOSITORY}/releases?per_page=100")
    if token := os.environ.get("GITHUB_TOKEN"):
        request.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(request, timeout=30) as response:
        releases = json.load(response)
    final = [
        release
        for release in releases
        if not release["draft"] and not release["prerelease"] and re.fullmatch(r"v\d+\.\d+\.\d+", release["tag_name"])
    ]
    return sorted(final, key=number, reverse=True)


def files(release):
    """The file of each system that the release has, and its checksums."""
    assets = {asset["name"]: asset for asset in release["assets"]}
    names = {system: f"ferrumland-{release['tag_name'][1:]}{end}" for system, end in FILES.items()}
    names["sums"] = SUMS
    return {key: assets[name] for key, name in names.items() if name in assets}


def link(url, text):
    return f'<a href="{html.escape(url)}">{text}</a>'


def date(release, words):
    day = datetime.date.fromisoformat(release["published_at"][:10])
    text = words["date"].format(day=day.day, month=words["months"][day.month - 1], year=day.year)
    return f'<time datetime="{day}">{text}</time>'


def block(releases, words):
    latest = releases[0]
    assets = files(latest)
    version = latest["tag_name"][1:]

    buttons, items = [], []
    for system, (name, about) in words["systems"].items():
        asset = assets[system]
        kind = FILES[system][FILES[system].index(".") :]
        about = f"{about}. {asset['size'] / 1e6:.0f} MB, {kind}"
        url = html.escape(asset["browser_download_url"])
        buttons.append(
            f'<p data-for="{system}" hidden><a class="button" href="{url}">'
            f"{words['download'].format(name)} <small>{about}</small></a></p>"
        )
        items.append(f'<li data-for="{system}">{link(url, name)} <span>{about}</span></li>')

    names = {system: name for system, (name, _) in words["systems"].items()} | {"sums": words["sums"]}
    rows = []
    for release in releases[:ROWS]:
        downloads = "".join(
            f"<li>{link(asset['browser_download_url'], names[key])}</li>" for key, asset in files(release).items()
        )
        rows.append(
            f'<tr><th scope="row">{release["tag_name"][1:]} {date(release, words)}</th>'
            f"<td><ul>{downloads}</ul></td><td>{link(release['html_url'], words['changes'])}</td></tr>"
        )

    return f"""
<div class="latest">
<p class="version"><strong>Ferrumland <b>{version}</b></strong> {date(latest, words)}
{link(latest["html_url"], words["changes"])}</p>
{"".join(buttons)}
<p data-for="phone" hidden>{words["phone"]}</p>
<details class="systems" open>
<summary data-others="{words["others"]}">{words["choose"]}</summary>
<ul>{"".join(items)}</ul>
</details>
</div>
<div class="versions">
<details>
<summary>{words["more"]}</summary>
<table>
<thead><tr>{"".join(f'<th scope="col">{column}</th>' for column in words["columns"])}</tr></thead>
<tbody>{"".join(rows)}</tbody>
</table>
</details>
<p>{link(RELEASES, words["all"])}</p>
</div>
"""


def bare(text):
    """Prettier breaks the lines its own way: only the rest has to be the same."""
    return re.sub(r"\s+", "", text)


def main():
    releases = published()
    if not releases:
        sys.exit("::error::GitHub has no release to download")
    if missing := {*FILES, "sums"} - files(releases[0]).keys():
        sys.exit(f"::error::{releases[0]['tag_name']} has no file for: {', '.join(sorted(missing))}")

    old = []
    for name, words in PAGES.items():
        path = SRC / name
        before, start, rest = path.read_text(encoding="utf-8").partition(START)
        now, end, after = rest.partition(END)
        if not start or not end:
            sys.exit(f"::error::{name} has lost the comments around the releases")
        new = block(releases, words)
        if bare(now) != bare(new):
            old.append(name)
            if "--check" not in sys.argv:
                path.write_text(before + start + new + end + after, encoding="utf-8")

    if "--check" in sys.argv and old:
        sys.exit(f"::error::{' and '.join(old)} do not have the releases of GitHub: run `npm run releases`")
    print(f"{releases[0]['tag_name']} is the latest of {len(releases)}. Pages changed: {', '.join(old) or 'none'}.")


if __name__ == "__main__":
    main()
