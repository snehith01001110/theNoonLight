#!/usr/bin/env python3
"""Check the site's pages before a push. Run: python3 -I tools/check-site.py

- every local href and src resolves to a file in the repository;
- no page loads anything from another host (stylesheets, scripts, images,
  fonts, iframes; plain <a> links out are fine);
- JSON-LD parses and the sitemap links to local pages.
Exits 1 with a list of problems, 0 when clean.
"""
import html.parser
import json
import os
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://thenoonlight.com"
SKIP_DIRS = {".git", "tools", "node_modules"}
problems = []


def bad(page, msg):
    problems.append("%s: %s" % (os.path.relpath(page, ROOT), msg))


class Page(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []          # (tag, attrs dict)
        self.stack = []
        self.jsonld = []
        self._in_ld = False
        self._ld = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if tag == "script" and a.get("type") == "application/ld+json":
            self._in_ld, self._ld = True, ""

    def handle_endtag(self, tag):
        if tag == "script" and self._in_ld:
            self._in_ld = False
            self.jsonld.append(self._ld)

    def handle_data(self, data):
        if self._in_ld:
            self._ld += data


def local_target(page, url):
    """The file a local URL names, or None for an outside or special link."""
    u = urllib.parse.urlsplit(url)
    if u.scheme in ("mailto", "tel", "data", "javascript"):
        return None
    if u.scheme or u.netloc:
        if (u.scheme + "://" + u.netloc) == SITE:
            path = u.path
        else:
            return None
    else:
        path = u.path
    if not path:
        return None          # a pure #fragment
    if path.startswith("/"):
        f = os.path.join(ROOT, path.lstrip("/"))
    else:
        f = os.path.normpath(os.path.join(os.path.dirname(page), path))
    if f.endswith("/") or os.path.isdir(f):
        f = os.path.join(f, "index.html")
    return f


def pages():
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".")]
        for f in files:
            if f.endswith(".html"):
                yield os.path.join(d, f)


LOADS = {"link": "href", "script": "src", "img": "src", "source": "src",
         "iframe": "src", "video": "src", "audio": "src", "embed": "src", "object": "data"}

for page in sorted(pages()):
    text = open(page, encoding="utf-8").read()
    p = Page()
    p.feed(text)
    ids = set(re.findall(r'\sid="([^"]+)"', text))
    for tag, a in p.tags:
        for attr in ("href", "src"):
            url = a.get(attr)
            if not url:
                continue
            u = urllib.parse.urlsplit(url)
            loads = LOADS.get(tag) == attr and not (tag == "link" and a.get("rel") in ("canonical", "alternate"))
            outside = (u.scheme in ("http", "https") and (u.scheme + "://" + u.netloc) != SITE)
            if loads and outside:
                bad(page, "loads from another host: <%s %s=%s>" % (tag, attr, url))
            if not u.scheme and not u.netloc and not u.path and u.fragment:
                if u.fragment not in ids:
                    bad(page, "anchor #%s has no target" % u.fragment)
                continue
            f = local_target(page, url)
            if f and not os.path.exists(f):
                bad(page, "%s=%s resolves to no file" % (attr, url))
    for m in re.finditer(r'url\(\s*["\']?(https?:)?//', text):
        bad(page, "inline style loads from another host")
    for ld in p.jsonld:
        try:
            json.loads(ld)
        except ValueError as e:
            bad(page, "JSON-LD doesn't parse: %s" % e)


sitemap = os.path.join(ROOT, "sitemap.xml")
try:
    sm = ET.parse(sitemap).getroot()
    locs = [loc.text for loc in sm.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    if SITE + "/" not in locs:
        bad(sitemap, "missing home page")
    for url in locs:
        if not url or not url.startswith(SITE + "/") or not os.path.isfile(local_target(sitemap, url)):
            bad(sitemap, "invalid page: %s" % url)
except ET.ParseError as e:
    bad(sitemap, str(e))

if problems:
    print("\n".join(problems))
    sys.exit(1)
print("site ok")
