#!/usr/bin/env node
/**
 * The one way btc-history content enters diBoaS (plan P18, D-A3).
 *
 *   node apps/web/scripts/btc-history/sync.mjs --from <btc-history checkout> [--scope data|all] [--reencode]
 *   node apps/web/scripts/btc-history/sync.mjs --from <checkout> --draft --out <dir>   (writes nowhere tracked)
 *   node apps/web/scripts/btc-history/sync.mjs --check                                 (re-hash what SOURCE.json records)
 *
 * Normal mode refuses a checkout with uncommitted changes, a commit that is not btc-history's `origin/main`, or a commit whose
 * `npm run check` fails (it runs it; that also builds the WebP files this script copies). It writes:
 *   - the 12 catalogues into packages/i18n/translations/<locale>/, byte for byte except the interface texts diBoaS
 *     does not show (LEFT_OUT_UI_KEYS), which the copy leaves out;
 *   - apps/web/src/lib/btc-history/data/timeline.json and images.json: only the fields the page reads (an allow-list),
 *     plus the catalogue keys derived with btc-history's own slug();
 *   - the WebP files into apps/web/public/assets/btc-history/ without their EXIF/XMP metadata (webp.mjs), only the
 *     ones whose bytes changed;
 *   - data/contentShape.json (derived counts) and data/SOURCE.json (btc-history commit + sha256 of every file written).
 * `--scope data` writes only data/. A run that would rewrite more than 10% of the existing images stops unless
 * `--reencode` is given, so an upstream encoder change cannot silently rewrite the published history.
 * The commit that records a sync names `btc-history@<sha>` in its message (BTC-SYNC-1).
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { stripWebpMetadata } from './webp.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '../../../..');
export const LOCALES = ['en', 'pt-BR', 'es', 'de'];
export const CATALOGUES = ['btc-history-ui', 'btc-history-stories', 'btc-history-images'];
export const DATA_DIR = 'apps/web/src/lib/btc-history/data';
export const IMAGE_DIR = 'apps/web/public/assets/btc-history';
export const IMAGE_URL_PREFIX = '/assets/btc-history';
export const SOURCE_FILE = `${DATA_DIR}/SOURCE.json`;
const REWRITE_LIMIT = 0.1;

/**
 * Interface texts the diBoaS copy leaves out, so the reachability ratchet stays exact: a `group.key`, or a whole `group`.
 * A listed key or group that btc-history no longer has stops the sync, so the list shrinks with btc-history.
 */
export const LEFT_OUT_UI_KEYS = [
  // Read only by btc-history's own standalone site (plan P18, D-A16 as amended): its tab title with a story, its
  // no-JavaScript message, and a photo-credit fallback no story reaches.
  'page.titleWithStory',
  'page.noscript',
  'carousel.historicalPhoto',
  'carousel.dateAndCreditShown',
  'dialog.historicalPhotoCredit',
  // Removed from the diBoaS page by the founder on 2026-12-15 (plan P18 §14; DR-2026-11-25 amendment): the record
  // boundary bar, the bar under the ruler, the caption bar's label and tags, the dialog's image label and its
  // date-precision line. Never re-added without the founder.
  'boundary',
  'meta',
  'imageLabels',
  'carousel.aiIllustration',
  'carousel.plainEnglish',
  'carousel.evidenceIncluded',
  'dialog.aiIllustration',
  'dialog.precision',
];

/** A malformed list stops the sync with its own message, not as "gone from btc-history". */
export function checkLeftOut(keys) {
  const seen = new Set();
  for (const key of keys) {
    if (key.split('.').length > 2)
      throw new Error(`LEFT_OUT_UI_KEYS: ${key} is nested deeper than group.key`);
    if (seen.has(key)) throw new Error(`LEFT_OUT_UI_KEYS: ${key} is listed twice`);
    seen.add(key);
  }
  for (const key of keys) {
    const [group, leaf] = key.split('.');
    if (leaf !== undefined && seen.has(group))
      throw new Error(`LEFT_OUT_UI_KEYS: ${key} is inside ${group}, which is listed whole`);
  }
}
checkLeftOut(LEFT_OUT_UI_KEYS);

/** The diBoaS copy of one catalogue: btc-history's file, without the interface texts diBoaS leaves out. */
export function catalogueCopy(name, text, where) {
  if (name !== 'btc-history-ui') return Buffer.from(text);
  const catalogue = JSON.parse(text);
  for (const key of LEFT_OUT_UI_KEYS) {
    const [group, leaf] = key.split('.');
    const owner = leaf === undefined ? catalogue : catalogue[group];
    const field = leaf === undefined ? group : leaf;
    if (!owner || typeof owner !== 'object' || !Object.hasOwn(owner, field))
      throw new Error(`${where}: ${key} is gone from btc-history; remove it from LEFT_OUT_UI_KEYS`);
    delete owner[field];
  }
  return Buffer.from(JSON.stringify(catalogue, null, 2) + '\n');
}

/** btc-history's catalogue key for a label (app/i18n-keys.mjs), reproduced exactly. */
export const slug = (s) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w))
    .join('');

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
/** `/assets/approved-v18/x.jpg` → `/assets/btc-history/approved-v18/x.jpg` (the base the variants hang off). */
/** An upstream image path: `/assets/` then plain path segments only (no `..`, no empty or dot segment). */
export function assetPath(src) {
  const rest =
    typeof src === 'string' && src.startsWith('/assets/') ? src.slice('/assets/'.length) : null;
  if (!rest || rest.split('/').some((seg) => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(seg)))
    throw new Error(`refused image path ${JSON.stringify(src)}`);
  return rest;
}
/** A repo-relative path that stays under `dir` once resolved, or throws. */
export function contained(dir, rel) {
  const base = path.resolve(REPO_ROOT, dir);
  const target = path.resolve(REPO_ROOT, rel);
  if (!target.startsWith(base + path.sep)) throw new Error(`refused path outside ${dir}: ${rel}`);
  return target;
}
const localSrc = (src) => `${IMAGE_URL_PREFIX}/${assetPath(src)}`;
const variantFile = (src, width) => `${src.replace(/\.[a-z0-9]+$/i, '')}-${width}.webp`;

/** The fields of one story the page reads. Text (title, summary, lead, date, sections, keywords) comes from the catalogue. */
function stripEvent(e) {
  return {
    id: e.id,
    kind: e.kind,
    year: e.year,
    art: e.art,
    theme: e.theme,
    developing: Boolean(e.developing),
    hasAssumption: Boolean(e.assumption),
    topicKey: slug(e.topic),
    sectionKeys: e.sections.map(([heading]) => slug(heading)),
    sources: e.sources,
  };
}

/** The image record of one story: which registry it came from and the fields the image components read. */
function stripImages(complete, documentary, pilot) {
  const out = {};
  for (const [art, d] of Object.entries(complete))
    out[art] = {
      registry: 'complete',
      id: d.id,
      src: localSrc(d.src),
      type: d.type,
      ...(d.fit ? { fit: d.fit } : {}),
      ...(d.position ? { position: d.position } : {}),
      ...(d.width ? { width: d.width, height: d.height } : {}),
      ...(d.page ? { page: d.page } : {}),
      ...(d.licenseUrl ? { licenseUrl: d.licenseUrl } : {}),
    };
  for (const [art, d] of Object.entries(documentary)) {
    if (out[art]) continue; // the page checks the complete registry first (TimelineObjects.tsx)
    out[art] = {
      registry: 'documentary',
      id: d.id,
      src: localSrc(d.src),
      kind: d.kind,
      page: d.page,
      ...(d.licenseUrl ? { licenseUrl: d.licenseUrl } : {}),
    };
  }
  for (const [art, d] of Object.entries(pilot)) {
    if (out[art]) continue;
    out[art] = { registry: 'pilot', id: d.id, src: localSrc(d.src), scene: Boolean(d.scene) };
  }
  return out;
}

/** Build every output in memory from a btc-history checkout. */
export function buildFromCheckout(from) {
  const app = (f) => readJson(path.join(from, 'app', f));
  const data = app('timeline-data.json');
  const images = stripImages(
    app('complete-images.json'),
    app('documentary-images.json'),
    app('pilot-images.json')
  );
  const variantsIn = app('image-variants.json');
  const used = new Set(data.events.map((e) => e.art));
  for (const art of used)
    if (!images[art]) throw new Error(`story image ${art} has no registry entry`);
  const sourceIds = new Set(data.events.flatMap((e) => e.sources));
  const variants = {};
  const webp = new Map(); // repo-relative target → absolute source file
  for (const art of [...used].sort((a, b) => a - b)) {
    const original = Object.keys(variantsIn).find((src) => localSrc(src) === images[art].src);
    if (!original) throw new Error(`no image variants for ${images[art].src}`);
    const v = variantsIn[original];
    variants[images[art].src] = { width: v.width, height: v.height, widths: v.widths };
    for (const w of v.widths) {
      if (!Number.isInteger(w) || w <= 0)
        throw new Error(`refused image width ${w} for ${original}`);
      const rel = assetPath(variantFile(original, w));
      webp.set(`${IMAGE_DIR}/${rel}`, path.join(from, 'dist/assets', rel));
    }
  }
  const timeline = {
    metadata: { cutoff: data.metadata.cutoff, reviewedAt: data.metadata.reviewedAt },
    events: data.events.map(stripEvent),
    sources: data.sources
      .filter((s) => sourceIds.has(s.id))
      .map(({ id, name, url: href }) => ({ id, name, url: href })),
    paths: data.paths.map(({ id, members }) => ({ id, members })),
  };
  const byKind = (k) => timeline.events.filter((e) => e.kind === k).length;
  const contentShape = {
    events: timeline.events.length,
    history: byKind('history'),
    milestones: byKind('milestone'),
    proposals: byKind('proposal'),
    paths: timeline.paths.length,
    sources: timeline.sources.length,
    images: Object.keys(variants).length,
    webp: webp.size,
  };
  const catalogues = new Map();
  for (const locale of LOCALES)
    for (const name of CATALOGUES)
      catalogues.set(
        `packages/i18n/translations/${locale}/${name}.json`,
        catalogueCopy(
          name,
          fs.readFileSync(path.join(from, 'i18n', locale, `${name}.json`), 'utf8'),
          `${locale}/${name}`
        )
      );
  const dataFiles = new Map([
    [`${DATA_DIR}/timeline.json`, json(timeline)],
    [`${DATA_DIR}/images.json`, json({ images, variants })],
    [`${DATA_DIR}/contentShape.json`, json(contentShape)],
  ]);
  return { dataFiles, catalogues, webp, contentShape };
}

const git = (cwd, ...args) =>
  execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();

/** Refuse anything but a clean checkout of btc-history's main whose own checks pass. Returns its commit id. */
function verifyCheckout(from) {
  if (git(from, 'status', '--porcelain'))
    throw new Error('btc-history checkout has uncommitted changes');
  const head = git(from, 'rev-parse', 'HEAD');
  // Only what btc-history has published: a local `main` may hold commits nobody reviewed.
  const published = (() => {
    try {
      return git(from, 'rev-parse', '--verify', '--quiet', 'origin/main^{commit}');
    } catch {
      return null;
    }
  })();
  if (head !== published) throw new Error(`btc-history HEAD ${head} is not origin/main`);
  const check = spawnSync('npm', ['run', 'check'], { cwd: from, stdio: 'inherit' });
  if (check.status !== 0)
    throw new Error('btc-history `npm run check` failed; nothing was written');
  return head;
}

function writeFile(root, rel, content) {
  const target = path.join(root, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return sha256(typeof content === 'string' ? Buffer.from(content) : content);
}

export function sync({ from, scope = 'all', draft = false, out, reencode = false }) {
  const root = draft ? path.resolve(out ?? '') : REPO_ROOT;
  if (draft && (root === REPO_ROOT || root.startsWith(REPO_ROOT + path.sep)))
    throw new Error('--draft writes outside the repository; give --out a folder elsewhere');
  const commit = draft ? git(from, 'rev-parse', 'HEAD') : verifyCheckout(from);
  const built = buildFromCheckout(from);
  const previous = fs.existsSync(path.join(REPO_ROOT, SOURCE_FILE))
    ? readJson(path.join(REPO_ROOT, SOURCE_FILE)).files
    : {};
  const files = {};
  for (const [rel, content] of built.dataFiles) files[rel] = writeFile(root, rel, content);
  if (scope === 'all') {
    for (const [rel, bytes] of built.catalogues) files[rel] = writeFile(root, rel, bytes);
    const pending = [];
    let rewrites = 0;
    let existing = 0;
    for (const [rel, abs] of built.webp) {
      if (!fs.existsSync(abs))
        throw new Error(`missing built image ${rel}; run npm run check in btc-history`);
      const bytes = stripWebpMetadata(fs.readFileSync(abs));
      const hash = sha256(bytes);
      if (previous[rel]) {
        existing += 1;
        if (previous[rel] !== hash) rewrites += 1;
      }
      pending.push([rel, bytes, hash]);
    }
    if (existing && rewrites / existing > REWRITE_LIMIT && !reencode)
      throw new Error(
        `${rewrites} of ${existing} existing images would be rewritten; re-run with --reencode if that is intended`
      );
    for (const [rel, bytes, hash] of pending) {
      if (draft || previous[rel] !== hash || !fs.existsSync(path.join(root, rel)))
        writeFile(root, rel, bytes);
      files[rel] = hash;
    }
    if (!draft)
      for (const rel of Object.keys(previous))
        if (rel.startsWith(`${IMAGE_DIR}/`) && !files[rel])
          fs.rmSync(contained(IMAGE_DIR, rel), { force: true });
  } else {
    for (const [rel, hash] of Object.entries(previous)) if (!files[rel]) files[rel] = hash;
  }
  // Code-unit order, the same on every machine (localeCompare depends on the locale).
  const sorted = Object.fromEntries(
    Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  );
  writeFile(root, SOURCE_FILE, json({ source: 'btc-history', commit, files: sorted }));
  return { commit, contentShape: built.contentShape, written: Object.keys(sorted).length, root };
}

/** Re-hash every file SOURCE.json records. Returns the list of mismatches (empty when the copy is intact). */
export function check(root = REPO_ROOT) {
  const { files } = readJson(path.join(root, SOURCE_FILE));
  return Object.entries(files)
    .filter(
      ([rel, hash]) =>
        !fs.existsSync(path.join(root, rel)) ||
        sha256(fs.readFileSync(path.join(root, rel))) !== hash
    )
    .map(([rel]) => rel);
}

function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (argv.includes('--check')) {
    const bad = check();
    if (bad.length) {
      console.error(
        `✗ ${bad.length} file(s) differ from SOURCE.json:\n  ${bad.slice(0, 20).join('\n  ')}`
      );
      process.exit(1);
    }
    console.log('✓ every synced btc-history file matches SOURCE.json');
    return;
  }
  const from = arg('--from');
  if (!from)
    throw new Error(
      'usage: sync.mjs --from <btc-history checkout> [--scope data|all] [--draft --out <dir>]'
    );
  const draft = argv.includes('--draft');
  if (draft && !arg('--out')) throw new Error('--draft needs --out <dir> outside the repository');
  const result = sync({
    from: path.resolve(from),
    scope: arg('--scope') ?? 'all',
    draft,
    out: arg('--out'),
    reencode: argv.includes('--reencode'),
  });
  console.log(
    `✓ btc-history@${result.commit.slice(0, 12)} → ${result.written} files (${JSON.stringify(result.contentShape)})`
  );
  if (!draft)
    console.log(`  name it in the commit message: btc-history@${result.commit.slice(0, 12)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  }
}
