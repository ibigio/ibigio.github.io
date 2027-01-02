#!/bin/bash

# Loop through all markdown files in blog-md/
for md_file in blog-md/*.md; do
  # Extract filename without path and extension
  filename=$(basename "$md_file" .md)

  # Convert markdown to HTML using pandoc
  pandoc "$md_file" \
    -f gfm+footnotes \
    -t html \
    -s \
    --syntax-highlighting=none \
    --template=templates/post.html \
    -o "blog/$filename.html"

  echo "Built: $md_file -> blog/$filename.html"
done

# RSS feed (feed.xml) from each post's front matter.
# Posts need `published: YYYY-MM-DD`; the description is the first paragraph.
python3 - <<'PY'
import html, re
from datetime import datetime, timezone
from email.utils import format_datetime
from pathlib import Path

SITE = "https://ilanbigio.com"
items = []
posts = []
for md in sorted(Path("blog-md").glob("*.md")):
    text = md.read_text()
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    if not m:
        continue
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines() if ": " in line)
    if "published" not in meta:
        continue
    first_para = next(p for p in m.group(2).strip().split("\n\n") if p.strip() and not p.startswith("<"))
    first_para = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", first_para)  # [text](url) -> text
    first_para = re.sub(r"[*_`]", "", " ".join(first_para.split()))
    date = datetime.strptime(meta["published"], "%Y-%m-%d").replace(hour=12, tzinfo=timezone.utc)
    url = f"{SITE}/blog/{meta.get('slug', md.stem)}"
    posts.append((date, meta["title"], f"/blog/{meta.get('slug', md.stem)}"))
    items.append((date, f"""    <item>
      <title>{html.escape(meta['title'])}</title>
      <link>{url}</link>
      <guid>{url}</guid>
      <pubDate>{format_datetime(date)}</pubDate>
      <description>{html.escape(first_para)}</description>
    </item>"""))

items.sort(reverse=True)
latest = format_datetime(items[0][0]) if items else ""
Path("feed.xml").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Ilan Bigio</title>
    <link>{SITE}/</link>
    <description>Writing by Ilan Bigio</description>
    <language>en</language>
    <lastBuildDate>{latest}</lastBuildDate>
    <atom:link href="{SITE}/feed.xml" rel="self" type="application/rss+xml"/>
{chr(10).join(i for _, i in items)}
  </channel>
</rss>
""")
print(f"Built: feed.xml ({len(items)} post{'s' if len(items) != 1 else ''})")

# Writing page (blog/index.html): every post, newest first, under its year.
# The homepage list in index.html is hand-picked and separate.
posts.sort(reverse=True)
rows, year = [], None
for date, title, url in posts:
    if date.year != year:
        if year is not None:
            rows.append("    </ul>")
        year = date.year
        rows += [f'    <p class="year">{year}</p>', '    <ul class="post-list">']
    rows.append(f'      <li><a href="{url}">{html.escape(title)}</a></li>')
if posts:
    rows.append("    </ul>")
page = Path("blog/index.html")
page.write_text(re.sub(r"(<!-- posts:start[^>]*-->\n).*?( *<!-- posts:end -->)", lambda m: m.group(1) + "\n".join(rows) + "\n" + m.group(2), page.read_text(), flags=re.S))
print(f"Built: blog/index.html ({len(posts)} post{'s' if len(posts) != 1 else ''})")

# sitemap.xml: every page, plus the photo as the homepage's image (it only
# appears after tapping "human", so search engines can't see it on load).
pages = [f"""  <url>
    <loc>{SITE}/</loc>
    <image:image><image:loc>{SITE}/images/profile.jpg</image:loc></image:image>
  </url>""", f"  <url><loc>{SITE}/blog/</loc></url>"]
pages += [f"  <url><loc>{SITE}{url}</loc></url>" for _, _, url in posts]
Path("sitemap.xml").write_text("""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
""" + "\n".join(pages) + "\n</urlset>\n")
print(f"Built: sitemap.xml ({len(pages)} pages)")
PY
