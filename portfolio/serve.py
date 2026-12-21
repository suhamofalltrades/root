#!/usr/bin/env python3
"""Local server for the portfolio: static files plus a live /api/blogs index.

No dependencies. Run with:  py serve.py --port 8765
Binds 0.0.0.0 so other devices on the local network can open
http://<this-pc-lan-ip>:8765/blog
"""

from __future__ import annotations

import argparse
import html
import json
import math
import re
import threading
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
BLOG_DIR = BASE_DIR / "resources" / "blogs"
WORD_SECONDS = 220
EXCERPT_LIMIT = 260
MAX_TAGS = 6
ANIMATIONS = {"scan", "pulse", "sweep", "drift"}

TAG_RE = re.compile(r"<[^>]+>")
SCRIPT_STYLE_RE = re.compile(r"<(script|style)\b[^>]*>.*?</\1>", re.I | re.S)
META_RE = re.compile(
    r'<meta\b[^>]*name\s*=\s*["\']([^"\']+)["\'][^>]*content\s*=\s*["\']([^"\']*)["\']',
    re.I,
)
META_RE_REV = re.compile(
    r'<meta\b[^>]*content\s*=\s*["\']([^"\']*)["\'][^>]*name\s*=\s*["\']([^"\']+)["\']',
    re.I,
)
TIME_RE = re.compile(r"<time\b[^>]*datetime\s*=\s*[\"']([^\"']+)[\"']", re.I)
H1_RE = re.compile(r"<h1\b[^>]*>(.*?)</h1>", re.I | re.S)
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)
ARTICLE_RE = re.compile(r"<article\b[^>]*class\s*=\s*[\"'][^\"']*\bpost-body\b[^\"']*[\"'][^>]*>(.*?)</article>", re.I | re.S)
HEADING_RE = re.compile(r"<h([23])\b[^>]*>(.*?)</h\1>", re.I | re.S)
ID_ATTR_RE = re.compile(r'\bid\s*=\s*["\']([^"\']+)["\']', re.I)
DATA_ANIM_RE = re.compile(r'\bdata-anim\s*=\s*["\']([^"\']+)["\']', re.I)
SLUG_RE = re.compile(r"[^a-z0-9]+")


def strip_tags(fragment: str) -> str:
    fragment = SCRIPT_STYLE_RE.sub(" ", fragment)
    fragment = TAG_RE.sub(" ", fragment)
    return html.unescape(re.sub(r"\s+", " ", fragment)).strip()


def dedupe_section_ids(sections: list[dict]) -> list[dict]:
    """Keep section ids stable, but make duplicates unique like browsers do."""
    used: set[str] = set()
    for index, section in enumerate(sections):
        base = re.sub(r"[^a-z0-9_-]+", "-", str(section.get("id", "")).lower()).strip("-") or f"section-{index + 1}"
        section_id = base
        suffix = 2
        while section_id in used:
            section_id = f"{base}-{suffix}"
            suffix += 1
        section["id"] = section_id
        used.add(section_id)
    return sections


def meta_content(raw: str, name: str) -> str | None:
    for pattern in (META_RE, META_RE_REV):
        match = pattern.search(raw)
        if match:
            key, value = match.group(1).lower(), match.group(2)
            if key == name.lower():
                return html.unescape(value)
    return None


def parse_date(raw: str, fallback: datetime) -> datetime:
    value = raw.strip()
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        for fmt in ("%Y-%m-%d", "%d %B %Y", "%B %d, %Y"):
            try:
                parsed = datetime.strptime(value, fmt)
                break
            except ValueError:
                continue
        else:
            return fallback
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def slugify(filename: str) -> str:
    stem = filename[:-5] if filename.lower().endswith(".html") else filename
    return SLUG_RE.sub("-", stem.lower()).strip("-")


def parse_post(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8", errors="replace")
    title = strip_tags((TITLE_RE.search(raw).group(1) if TITLE_RE.search(raw) else ""))
    h1 = H1_RE.search(raw)
    if h1:
        title = strip_tags(h1.group(1)) or title
    description = meta_content(raw, "description") or ""
    tags_raw = meta_content(raw, "tags") or ""
    tags = [tag.strip() for tag in tags_raw.split(",") if tag.strip()][:MAX_TAGS]
    read_raw = meta_content(raw, "read-time")
    body_match = ARTICLE_RE.search(raw)
    body = body_match.group(1) if body_match else raw
    text = strip_tags(body)
    word_count = len(text.split()) or 1
    if read_raw:
        try:
            read_time = max(1, int(float(read_raw)))
        except ValueError:
            read_time = max(1, math.ceil(word_count / WORD_SECONDS))
    else:
        read_time = max(1, math.ceil(word_count / WORD_SECONDS))
    date_match = TIME_RE.search(raw)
    fallback_date = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
    published = parse_date(date_match.group(1) if date_match else "", fallback_date)
    anim_match = DATA_ANIM_RE.search(raw)
    anim = anim_match.group(1).lower() if anim_match else "scan"
    if anim not in ANIMATIONS:
        anim = "scan"
    sections = []
    for heading in HEADING_RE.finditer(body):
        heading_text = strip_tags(heading.group(2))
        if not heading_text:
            continue
        heading_id = ID_ATTR_RE.search(heading.group(0))
        sections.append(
            {
                "id": heading_id.group(1) if heading_id else slugify(heading_text),
                "text": heading_text,
            }
        )
    dedupe_section_ids(sections)
    excerpt = description or text[:EXCERPT_LIMIT]
    if len(excerpt) > EXCERPT_LIMIT:
        excerpt = excerpt[: EXCERPT_LIMIT - 1].rstrip() + "…"
    return {
        "id": slugify(path.name),
        "title": title or "Untitled",
        "excerpt": excerpt,
        "date": published.date().isoformat(),
        "readTime": read_time,
        "wordCount": word_count,
        "tags": tags,
        "anim": anim,
        "sections": sections[:24],
        "url": f"resources/blogs/{path.name}",
        "file": path.name,
    }


def list_blogs() -> tuple[list[dict], list[str]]:
    posts = []
    warnings = []
    if not BLOG_DIR.is_dir():
        return posts, [f"Missing blog directory: {BLOG_DIR}"]
    for path in sorted(BLOG_DIR.glob("*.html")):
        if path.name.startswith("_") or path.name.lower() == "readme.html":
            continue
        try:
            posts.append(parse_post(path))
        except Exception as exc:
            warnings.append(f"{path.name}: {exc}")
    posts.sort(key=lambda post: (post["date"], post["id"]), reverse=True)
    return posts, warnings


class Handler(SimpleHTTPRequestHandler):
    def guess_type(self, path):
        ctype = super().guess_type(path)
        if ctype and (ctype.startswith("text/") or ctype in ("application/javascript", "application/json")):
            if "charset=" not in ctype.lower():
                ctype += "; charset=utf-8"
        return ctype

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline' https: https://fonts.googleapis.com; "
            "font-src 'self' https: data:; script-src 'self' 'unsafe-inline'; "
            "connect-src 'self' https://api.github.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
        )
        self.send_header("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, "Not found")
        return None

    def do_HEAD(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if ".." in path.split("/"):
            self.send_error(403, "Forbidden")
            return

        if path == "/blog/":
            self.send_response(301)
            self.send_header("Location", "/blog" + (f"?{parsed.query}" if parsed.query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/api/blogs":
            posts, warnings = list_blogs()
            payload = {
                "count": len(posts),
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "posts": posts,
                "warnings": warnings,
            }
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return

        if path == "/api/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", "2")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return

        if path == "/blog":
            self.path = "/blog.html"
        super().do_HEAD()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if ".." in path.split("/"):
            self.send_error(403, "Forbidden")
            return

        if path == "/blog/":
            self.send_response(301)
            self.send_header("Location", "/blog" + (f"?{parsed.query}" if parsed.query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/blog":
            self.path = "/blog.html"
            return super().do_GET()

        if path == "/api/blogs":
            posts, warnings = list_blogs()
            payload = {
                "count": len(posts),
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "posts": posts,
                "warnings": warnings,
            }
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/api/health":
            body = b'{"ok":true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        return super().do_GET()


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve the portfolio locally.")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="0.0.0.0")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Serving {BASE_DIR} on http://0.0.0.0:{args.port}/blog")
    print(f"Local:      http://127.0.0.1:{args.port}/blog")
    print(f"Network:    http://<your-lan-ip>:{args.port}/blog")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()