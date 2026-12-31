#!/usr/bin/env node
// Layout-data templates: several thousand journals, conferences and schools
// whose layout was measured and written as ordinary LaTeX. They are too many
// for one zip each, so one pack file per category holds them back to back and
// catalog/typage-formats.v1.json says where each one is. The desktop app
// reads the names, and only the byte range of the one the user opens.
//
//   node tools/formats.mjs --segments <dir> --records <records.jsonl> \
//        --release-tag templates-YYYY.MM.DD [--out dist]
//   node tools/formats.mjs --check [--packs <dir>]
//
// <dir>/<name>.zip is one template: manifest.json, its files and
// previews/page-N.webp; <name> is the last part of the record's `source`. A
// record without a zip is left out. A pack whose bytes did not change keeps
// the release it is already in, so it is not uploaded again.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { REPO_ROOT, ToolError, parseArgs, readJson, rel, run, sha256 } from './lib/common.mjs';
import { readZipEntry } from './lib/zip.mjs';

export const INDEX = path.join(REPO_ROOT, 'catalog', 'typage-formats.v1.json');
const SCHEMA = '7d24h-typage-format-index/v1';
const CATEGORIES = ['journal-zh', 'journal', 'conference', 'thesis-cn', 'thesis', 'report', 'grant', 'general'];
const TAG = /^templates-\d{4}\.\d{2}\.\d{2}(?:\.\d{1,3})?$/;
const ID = /^[a-z][a-z0-9-]{1,62}$/;
// The app refuses more than this (TYPAGE_FORMAT_LIMITS).
const MAX_SEGMENT_BYTES = 2 * 1024 * 1024;
const MAX_INDEX_BYTES = 8 * 1024 * 1024;

/** The rows of one category with their offsets, as text to compare. */
const layoutOf = (index, file) => {
  const pack = index.packs.findIndex(item => item.file === file);
  return pack < 0 ? null : JSON.stringify(index.rows.filter(row => row[5] === pack).map(row => [row[0], ...row.slice(6)]));
};

function build(options) {
  const { segments, records, 'release-tag': tag } = options;
  if (!segments || !records || !TAG.test(tag ?? ''))
    throw new ToolError('--segments <dir>, --records <file> and --release-tag templates-YYYY.MM.DD are required');
  const out = path.resolve(options.out ?? path.join(REPO_ROOT, 'dist'));
  mkdirSync(out, { recursive: true });
  const all = readFileSync(records, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
  all.sort((a, b) => (a.id < b.id ? -1 : 1));
  const own = new Set(existsSync(path.join(REPO_ROOT, 'catalog', 'catalog.v1.json'))
    ? readJson(path.join(REPO_ROOT, 'catalog', 'catalog.v1.json')).templates.filter(t => t.docFormat === 'typage').map(t => t.id)
    : []);

  const index = { schema: SCHEMA, generatedAt: new Date().toISOString(), categories: CATEGORIES, packs: [], rows: [] };
  const seen = new Set();
  let missing = 0;
  for (const [category, name] of CATEGORIES.entries()) {
    const parts = [];
    let offset = 0;
    for (const record of all.filter(item => item.category === name)) {
      const file = path.join(segments, `${record.source.split('/').at(-1)}.zip`);
      if (!existsSync(file)) {
        missing++;
        continue;
      }
      const { id } = record;
      if (!ID.test(id) || seen.has(id)) throw new ToolError(`${id}: not a template id, or listed twice`);
      if (own.has(id)) throw new ToolError(`${id}: the catalog has a template of this id`);
      seen.add(id);
      const bytes = readFileSync(file);
      if (bytes.length > MAX_SEGMENT_BYTES) throw new ToolError(`${id}: ${bytes.length} bytes`);
      const manifest = JSON.parse(readZipEntry(bytes, 'manifest.json')?.toString('utf8') ?? 'null');
      if (manifest?.id !== id) throw new ToolError(`${id}: ${rel(file)} holds ${manifest?.id ?? 'no manifest.json'}`);
      for (const item of manifest.files) {
        const data = readZipEntry(bytes, item.path);
        if (!data || data.length !== item.bytes || sha256(data) !== item.sha256)
          throw new ToolError(`${id}: ${item.path} does not match manifest.json`);
      }
      index.rows.push([id, record.nameZh, record.name, record.aliases ?? [], category, index.packs.length, offset, bytes.length, sha256(bytes)]);
      parts.push(bytes);
      offset += bytes.length;
    }
    if (!parts.length) continue;
    const file = `typage-formats-${name}.pack`;
    writeFileSync(path.join(out, file), Buffer.concat(parts));
    index.packs.push({ file, releaseTag: tag, bytes: offset });
  }

  const before = existsSync(INDEX) ? readJson(INDEX) : null;
  for (const pack of index.packs) {
    const kept = before?.packs.find(item => item.file === pack.file);
    if (kept && layoutOf(before, pack.file) === layoutOf(index, pack.file)) pack.releaseTag = kept.releaseTag;
  }
  // One row a line, so a change to one template is one changed line in git.
  const { rows, ...head } = index;
  const text = `${JSON.stringify(head).slice(0, -1)},"rows":[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n]}\n`;
  if (Buffer.byteLength(text) > MAX_INDEX_BYTES) throw new ToolError(`${rel(INDEX)}: larger than the app reads`);
  writeFileSync(INDEX, text);
  for (const pack of index.packs)
    console.log(`${pack.file}: ${rows.filter(row => index.packs[row[5]] === pack).length} templates, ${pack.bytes} bytes, ${pack.releaseTag}${pack.releaseTag === tag ? ' (upload)' : ''}`);
  console.log(`${rows.length} templates; ${missing} record(s) without a package left out`);
}

/** The index is consistent, and the packs in `dir` hold what it says. */
function check(dir) {
  const index = readJson(INDEX);
  if (index.schema !== SCHEMA) throw new ToolError(`${rel(INDEX)}: wrong schema`);
  const problems = [];
  const next = index.packs.map(() => 0);
  const ids = new Set();
  for (const [id, , , , category, pack, offset, bytes, sha] of index.rows) {
    if (ids.has(id)) problems.push(`${id}: twice`);
    ids.add(id);
    if (!index.categories[category] || !index.packs[pack]) problems.push(`${id}: no such category or pack`);
    else if (offset !== next[pack]) problems.push(`${id}: does not follow the one before it`);
    next[pack] = offset + bytes;
    if (!/^[0-9a-f]{64}$/.test(sha)) problems.push(`${id}: bad hash`);
  }
  for (const [at, pack] of index.packs.entries()) {
    if (next[at] !== pack.bytes) problems.push(`${pack.file}: ${pack.bytes} bytes, its rows end at ${next[at]}`);
    if (!TAG.test(pack.releaseTag)) problems.push(`${pack.file}: bad release tag`);
    const file = dir && path.join(dir, pack.file);
    if (!file || !existsSync(file)) continue;
    if (statSync(file).size !== pack.bytes) {
      problems.push(`${pack.file}: another size than the index says`);
      continue;
    }
    const data = readFileSync(file);
    for (const row of index.rows)
      if (row[5] === at && sha256(data.subarray(row[6], row[6] + row[7])) !== row[8]) problems.push(`${pack.file}: ${row[0]} differs`);
  }
  if (problems.length) throw new ToolError(problems.slice(0, 40).join('\n'));
  console.log(`${rel(INDEX)}: ${index.rows.length} templates in ${index.packs.length} packs`);
}

run(async () => {
  const { options } = parseArgs(process.argv.slice(2), {
    segments: 'string', records: 'string', 'release-tag': 'string', out: 'string', check: 'boolean', packs: 'string',
  });
  if (options.check) check(options.packs && path.resolve(options.packs));
  else build(options);
});
