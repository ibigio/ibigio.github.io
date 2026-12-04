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
    url = f"{SITE}/blog/{meta.get('slug', md.stem)}.html"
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
PY
