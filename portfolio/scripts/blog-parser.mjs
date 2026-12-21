/**
 * Blog resource reader.
 *
 * The blog index is data-driven: every .html file in resources/blogs/ is
 * treated as one entry. The file follows a small, repeatable structure:
 *
 *   <title>Post title — Site</title>
 *   <meta name="description" content="Card excerpt">
 *   <meta name="tags" content="Linux, C">
 *   <meta name="read-time" content="4">
 *   <time datetime="2026-12-16">December 16, 2026</time>
 *   <h1>Post title</h1>
 *   <article class="post-body">...</article>
 *
 * The reader extracts metadata, headings, and word count. Files starting with
 * "_" (for example _template.html) and README.html are ignored.
 */

import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ANIMATIONS = new Set(['scan', 'pulse', 'sweep', 'drift']);
const MAX_TAGS = 6;
const EXCERPT_LIMIT = 260;
const WORD_SECONDS = 220;

const HTML_ENTITY_RE = /&(amp|lt|gt|quot|#39|apos|nbsp|#\d+|#x[0-9a-f]+);/gi;

function decodeEntities(value) {
  return String(value ?? '')
    .replace(HTML_ENTITY_RE, (entity) => {
      switch (entity.toLowerCase()) {
        case '&amp;':
          return '&';
        case '&lt;':
          return '<';
        case '&gt;':
          return '>';
        case '&quot;':
          return '"';
        case '&#39;':
        case '&apos;':
          return "'";
        case '&nbsp;':
          return ' ';
        default: {
          const numeric = entity.slice(1, -1);
          if (numeric[0] === '#') {
            const code =
              numeric[1].toLowerCase() === 'x'
                ? parseInt(numeric.slice(2), 16)
                : parseInt(numeric.slice(1), 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
          }
          return entity;
        }
      }
    })
    .replace(/\u00a0/g, ' ');
}

function stripTags(value) {
  return decodeEntities(
    String(value ?? '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function getAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`,
    'i'
  );
  const match = re.exec(tag);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function getMeta(html, key) {
  const metaRe = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaRe.exec(html)) !== null) {
    const tag = match[0];
    const name = (getAttr(tag, 'name') || getAttr(tag, 'property') || '').toLowerCase();
    if (name === key.toLowerCase()) return getAttr(tag, 'content');
  }
  return null;
}

function getTitle(html) {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) {
    const text = stripTags(h1[1]);
    if (text) return text;
  }
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return title ? stripTags(title[1]) : '';
}

function getArticle(html) {
  const body = html.match(
    /<article\b[^>]*class=["'][^"']*\bpost-body\b[^"']*["'][^>]*>([\s\S]*?)<\/article>/i
  );
  if (body) return body[1];

  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  return article ? article[1] : html;
}

function firstParagraph(article) {
  const p = article.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
  return p ? stripTags(p[1]) : '';
}

function truncate(text, limit = EXCERPT_LIMIT) {
  const value = String(text ?? '').trim();
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  const safe = lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${safe.replace(/[.,;:]+$/, '')}…`;
}

function parseTags(value) {
  if (!value) return [];
  return [...new Set(
    String(value)
      .split(/[,;]/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, MAX_TAGS)
  )];
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function normalizeDate(value, fallback) {
  const raw = String(value ?? '').trim();
  const parsed = raw ? new Date(raw) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  const date = new Date(fallback);
  return Number.isNaN(date.getTime())
    ? new Date().toISOString().slice(0, 10)
    : date.toISOString().slice(0, 10);
}

function uniqueIds(sections) {
  const counts = new Map();
  for (const section of sections) {
    const base = section.id || 'section';
    const count = counts.get(base) || 0;
    counts.set(base, count + 1);
    section.id = count === 0 ? base : `${base}-${count}`;
  }
  return sections;
}

/**
 * Parse one blog HTML file into the shape used by the index and expand panel.
 */
export async function parseBlogFile(filePath, filename, mtime) {
  const raw = await readFile(filePath, 'utf8');
  const article = getArticle(raw);
  const text = stripTags(article);
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;

  const metaDescription =
    getMeta(raw, 'description') ||
    getMeta(raw, 'og:description') ||
    getMeta(raw, 'summary');

  const excerpt = truncate(metaDescription || firstParagraph(article) || text);

  const timeTag = raw.match(/<time\b[^>]*\bdatetime\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const timeText = raw.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i);
  const rawDate =
    (timeTag && (timeTag[1] || timeTag[2] || timeTag[3])) ||
    (timeText ? stripTags(timeText[1]) : '') ||
    getMeta(raw, 'date') ||
    getMeta(raw, 'article:published_time');

  const readMeta = Number(getMeta(raw, 'read-time') || getMeta(raw, 'reading-time') || 0);
  const readTime =
    Number.isFinite(readMeta) && readMeta > 0
      ? Math.round(readMeta)
      : Math.max(1, Math.ceil(wordCount / WORD_SECONDS));

  const animRaw = (raw.match(/\bdata-anim\s*=\s*["']([^"']+)["']/i) || [])[1];
  const anim = ANIMATIONS.has(String(animRaw || '').toLowerCase())
    ? String(animRaw).toLowerCase()
    : 'scan';

  const sections = [];
  const headingRe = /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
  let heading;
  while ((heading = headingRe.exec(article)) !== null) {
    const attrs = heading[2];
    const text = stripTags(heading[3]);
    if (!text) continue;
    let id = getAttr(attrs, 'id');
    if (!id) id = slugify(text);
    sections.push({ id, text });
  }
  uniqueIds(sections);

  const title =
    getTitle(raw) ||
    path.basename(filename, path.extname(filename)).replace(/[_-]+/g, ' ');

  return {
    id: path.basename(filename, path.extname(filename)),
    title,
    excerpt,
    date: normalizeDate(rawDate, mtime ? mtime.toISOString() : new Date().toISOString()),
    readTime,
    wordCount,
    tags: parseTags(getMeta(raw, 'tags') || getMeta(raw, 'keywords')),
    anim,
    sections,
    url: `resources/blogs/${filename}`,
    file: filename,
  };
}

/**
 * List and parse every indexable HTML entry in a directory.
 * Returns posts sorted newest first plus non-fatal warnings.
 */
export async function listBlogs(blogDir) {
  let entries;
  try {
    entries = await readdir(blogDir, { withFileTypes: true });
  } catch (error) {
    if (error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      return { posts: [], warnings: [`Blog directory not found: ${blogDir}`] };
    }
    throw error;
  }

  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => /\.html?$/i.test(name))
    .filter((name) => !name.startsWith('_'))
    .filter((name) => name.toLowerCase() !== 'readme.html')
    .sort();

  const posts = [];
  const warnings = [];

  for (const file of files) {
    try {
      const filePath = path.join(blogDir, file);
      const entry = await stat(filePath);
      posts.push(await parseBlogFile(filePath, file, entry.mtime));
    } catch (error) {
      warnings.push(`${file}: ${error?.message || String(error)}`);
    }
  }

  posts.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.id.localeCompare(b.id);
  });

  return { posts, warnings };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const blogDir = path.resolve('resources/blogs');
  const { posts, warnings } = await listBlogs(blogDir);
  const manifest = {
    generatedAt: new Date().toISOString(),
    count: posts.length,
    posts,
    warnings,
  };
  await writeFile(
    path.join(blogDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.log(`Indexed ${posts.length} blog(s) -> resources/blogs/manifest.json`);
  for (const warning of warnings) console.warn(`  ! ${warning}`);
  if (warnings.length) process.exitCode = 1;
}