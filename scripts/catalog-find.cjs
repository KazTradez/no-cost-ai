'use strict';

// Local discovery only: README listings are not provider attestations or
// permission to use an endpoint. No network, credentials or dependency install.
const { join } = require('node:path');
const { readLocalSnapshot } = require('./local-snapshot.cjs');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const { extractDirectoryLinks } = require('./directory-links.cjs');

const signupGroups = new Map([
  ['## No Signup Required', 'no-signup-listed'],
  ['## Signup Required', 'signup-listed'],
]);
const categories = new Map([
  ['### Chat Interfaces', 'chat'],
  ['### Media Generation', 'media'],
  ['### Voice & Music', 'voice'],
  ['### AI IDEs', 'ide'],
  ['### Developer APIs & Platforms', 'api'],
]);
const caveat = 'README-listed information only; availability, account requirements, prices, limits and safety are unverified. Never auto-select or send sensitive data based on this report.';

function cellsOf(row) {
  // As with the checker, deliberately use a narrow directory format, not
  // arbitrary Markdown. Escaped table separators are content, not a column.
  const cells = [];
  let cell = '';
  for (let i = 1; i < row.length; i++) {
    if (row[i] === '\\' && row[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (row[i] === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += row[i];
    }
  }
  if (cell.trim() || !row.trimEnd().endsWith('|')) cells.push(cell.trim());
  return cells;
}

function sourceText(cell) {
  if (!cell) return null;
  // Retain human-facing link labels, not external destinations. Readers can
  // inspect the exact local source line themselves; never export a route list.
  const display = cell.replace(/!?\[([^\[\]\r\n]{0,512})\]\([ \t]{0,32}https?:\/\/[^\s()\[\]<>"'\\]{1,4088}[ \t]{0,32}\)/gi, '$1');
  if (/https?:\/\//i.test(display)) throw new Error('Unrepresentable destination in catalog row');
  return display;
}

// A dated note is a directory author's claim, never provider attestation.
function validDate(value) {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function checkedDate(limit, incomplete) {
  if (!limit || incomplete || !extractDirectoryLinks(limit).length) return null;
  const notes = limit.match(/\(checked [^)]*\)/g) || [];
  const match = /\(checked ([0-9]{4}-[0-9]{2}-[0-9]{2})\)\.?$/.exec(limit);
  return notes.length === 1 && match && validDate(match[1]) ? match[1] : null;
}

function catalogRows(markdown) {
  extractDirectoryLinks(markdown); // preserve the existing global fail-closed link format gate
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(normalized))
    throw new Error('Unsupported control character in directory');
  // Hidden examples are not part of this catalog's supported section layout.
  // Reject them rather than let a hidden heading reclassify subsequent rows.
  if (/<!--|^ {0,3}(?:```|~~~)/m.test(normalized))
    throw new Error('Hidden directory layout unsupported');
  const result = [];
  const groupsSeen = new Set();
  const topicsSeen = new Set();
  let signup = null, category = null, table = false;
  for (const [i, raw] of normalized.split('\n').entries()) {
    const line = raw.trim();
    if (table === 'header') {
      const divider = line.startsWith('|') ? cellsOf(line) : [];
      if (divider.length !== 3 || !divider.every(cell => /^:?-{3,}:?$/.test(cell))) throw new Error('Missing directory table separator');
      table = 'rows';
      continue;
    }
    if (/^## /.test(line)) {
      signup = signupGroups.get(line) || null;
      category = null;
      table = false;
      if (signup && groupsSeen.has(signup)) throw new Error('Repeated directory signup group');
      if (signup) groupsSeen.add(signup);
      continue;
    }
    if (!signup) continue;
    if (/^### /.test(line)) {
      category = categories.get(line) || null;
      table = false;
      if (!category) throw new Error('Unknown directory category');
      const key = signup + ':' + category;
      if (topicsSeen.has(key)) throw new Error('Repeated directory category');
      topicsSeen.add(key);
      continue;
    }
    if (!category || !line.startsWith('|')) {
      table = false;
      continue;
    }
    const cells = cellsOf(line);
    if (cells.length === 3 && cells[0] === 'Link' && cells[1] === 'Free Models' && cells[2] === 'Limits') {
      table = 'header';
      continue;
    }
    if (!table) throw new Error('Directory row outside known table');
    const links = extractDirectoryLinks(cells[0] || '');
    // Discontinued placeholder rows have no link; do not offer them as providers.
    if (!links.length) {
      if (/\*\(removed: [^)]*\)\*/.test(cells[0] || '')) continue;
      throw new Error('Directory listing has no first-cell link');
    }
    if (cells.length > 3) throw new Error('Directory row has unexpected columns');
    const model = cells[1] || null, limit = cells[2] || null;
    const incomplete = cells.length !== 3 || !model || !limit || cells.some(cell => cell.includes('[...]'));
    result.push({
      sourceLine: i + 1, signupAsListed: signup, category,
      listingLabel: sourceText(cells[0]), modelsText: sourceText(model), limitsText: sourceText(limit),
      sourceStatus: incomplete ? 'incomplete-directory-row' : 'directory-row-only',
      sourceCheckedDate: checkedDate(limit, incomplete),
    });
  }
  if (table === 'header') throw new Error('Missing directory table separator');
  if (groupsSeen.size !== signupGroups.size) throw new Error('Directory signup groups missing');
  return result;
}

function findCatalog(markdown, { signup = 'all', category = 'all', query = '', limit = 25, checkedSince, reviewBefore, offset = 0, expectedDigest } = {}) {
  if (!['all', ...signupGroups.values()].includes(signup) ||
      !['all', ...categories.values()].includes(category) ||
      typeof query !== 'string' || [...query].length > 100 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 1024 * 1024 ||
      (expectedDigest !== undefined && (typeof expectedDigest !== 'string' || !/^[a-f0-9]{64}$/.test(expectedDigest))) ||
      (offset > 0 && expectedDigest === undefined) ||
      (checkedSince !== undefined && !validDate(checkedSince)) ||
      (reviewBefore !== undefined && (!validDate(reviewBefore) || checkedSince !== undefined))) throw new Error('Invalid catalog filter');
  const needle = query.trim().toLowerCase();
  const rows = catalogRows(markdown);
  const digest = createHash('sha256').update(markdown, 'utf8').digest('hex');
  if (expectedDigest !== undefined && digest !== expectedDigest) throw new Error('Catalog snapshot changed; restart the review');
  const matches = rows.filter(row =>
    (signup === 'all' || row.signupAsListed === signup) &&
    (category === 'all' || row.category === category) &&
    (checkedSince === undefined || (row.sourceCheckedDate !== null && row.sourceCheckedDate >= checkedSince)) &&
    (reviewBefore === undefined || row.sourceCheckedDate === null || row.sourceCheckedDate < reviewBefore) &&
    (!needle || [row.listingLabel, row.modelsText, row.limitsText]
      .some(value => value && value.toLowerCase().includes(needle))));
  return {
    schema: 'no-cost-ai.catalog-discovery.v1', caveat,
    sourceDigestSha256: digest,
    directoryRows: rows.length, matchedRows: matches.length,
    incompleteMatches: matches.filter(row => row.sourceStatus === 'incomplete-directory-row').length,
    checkedSince: checkedSince ?? null,
    ...(reviewBefore !== undefined ? { reviewBefore } : {}),
    datedMatches: matches.filter(row => row.sourceCheckedDate !== null).length,
    offset,
    nextOffset: offset + limit < matches.length ? offset + limit : null,
    truncated: offset + limit < matches.length, rows: matches.slice(offset, offset + limit),
  };
}

function main(argv) {
  const { values, tokens } = parseArgs({
    args: argv, strict: true, tokens: true, allowPositionals: false,
    options: {
      signup: { type: 'string' }, category: { type: 'string' },
      query: { type: 'string' }, limit: { type: 'string' }, 'checked-since': { type: 'string' }, 'review-before': { type: 'string' }, offset: { type: 'string' }, 'expect-digest': { type: 'string' }, help: { type: 'boolean' },
    },
  });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option' || seen.has(token.name)) throw new Error('Repeated or unsupported option');
    seen.add(token.name);
  }
  if (values.help) {
    if (seen.size !== 1) throw new Error('Use help on its own');
    console.log('Usage: node scripts/catalog-find.cjs [--signup all|no-signup-listed|signup-listed] [--category all|chat|media|voice|ide|api] [--query text] [--checked-since YYYY-MM-DD | --review-before YYYY-MM-DD] [--limit 1..100] [--offset 0..1048576 --expect-digest sha256]');
    return;
  }
  if (values.limit !== undefined && !/^[1-9][0-9]{0,2}$/.test(values.limit)) throw new Error('Invalid limit');
  if (values.offset !== undefined && !/^(0|[1-9][0-9]{0,6})$/.test(values.offset)) throw new Error('Invalid offset');
  const markdown = readLocalSnapshot(join(__dirname, '..', 'README.md'), { singleLink: true });
  console.log(JSON.stringify(findCatalog(markdown, { ...values, checkedSince: values['checked-since'], reviewBefore: values['review-before'], offset: values.offset === undefined ? 0 : Number(values.offset), expectedDigest: values['expect-digest'], limit: values.limit === undefined ? 25 : Number(values.limit) }), null, 2));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch { console.error('Catalog discovery refused invalid input or unsupported directory format. No requests made.'); process.exitCode = 1; }
}
module.exports = { catalogRows, findCatalog };
