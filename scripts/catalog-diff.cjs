'use strict';

// Compare two caller-selected local catalog snapshots. This is a review aid,
// never a source of routing decisions, free entitlement or live provider facts.
const { createHash } = require('node:crypto');
const { constants, closeSync, fstatSync, lstatSync, openSync, readSync } = require('node:fs');
const { parseArgs, TextDecoder } = require('node:util');
const { catalogRows } = require('./catalog-find.cjs');
const { extractDirectoryLinks } = require('./directory-links.cjs');

const MAX_SNAPSHOT_BYTES = 1024 * 1024;
const caveat = 'Directory snapshot changes only; listed claims, availability, account requirements, pricing, safety and entitlement are unverified. Exact row labels/groups do not establish provider identity. Do not auto-select models or send data based on this report. Link destinations are not emitted and no requests are made.';
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

function snapshot(text) {
  const rows = catalogRows(text);
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.signupAsListed, row.category, row.listingLabel]);
    const raw = lines[row.sourceLine - 1];
    // Reuse the existing strict, bounded Markdown parser. Keep destination
    // occurrences internal, including repeated destinations; never emit them.
    const destinations = extractDirectoryLinks(raw, { preserveOccurrences: true });
    const entry = { row, raw, destinations };
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return { groups, sourceDigestSha256: sha256(text), directoryRows: rows.length };
}

function evidence(entries) {
  return entries.map(({ row }) => ({
    sourceLine: row.sourceLine,
    sourceStatus: row.sourceStatus,
  }));
}

function diffCatalog(beforeText, afterText, { limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Invalid catalog diff limit');
  // Validate both full snapshots before constructing any report.
  const before = snapshot(beforeText), after = snapshot(afterText);
  const keys = [...new Set([...before.groups.keys(), ...after.groups.keys()])].sort();
  const counts = { added: 0, removed: 0, changed: 0, ambiguous: 0, unchanged: 0 };
  const changes = [];
  for (const key of keys) {
    const previous = before.groups.get(key) || [];
    const current = after.groups.get(key) || [];
    const { signupAsListed, category, listingLabel } = (previous[0] || current[0]).row;
    let type, changedFields;
    if (previous.length > 1 || current.length > 1) {
      // Reordering duplicate labels must not invent a correspondence.
      type = 'ambiguous';
    } else if (!previous.length) {
      type = 'added';
    } else if (!current.length) {
      type = 'removed';
    } else {
      const left = previous[0], right = current[0];
      changedFields = ['modelsText', 'limitsText', 'sourceStatus'].filter(field =>
        left.row[field] !== right.row[field]);
      if (JSON.stringify(left.destinations) !== JSON.stringify(right.destinations))
        changedFields.push('linkDestinations');
      // Preserve evidence of other edits such as Markdown formatting even
      // when the existing display projection and destinations are unchanged.
      if (!changedFields.length && left.raw !== right.raw) changedFields.push('sourceRow');
      if (!changedFields.length) {
        counts.unchanged++;
        continue;
      }
      type = 'changed';
    }
    counts[type]++;
    changes.push({
      type, signupAsListed, category, listingLabel,
      before: evidence(previous), after: evidence(current),
      ...(type === 'changed' ? { changedFields } : {}),
    });
  }
  const metadata = ({ sourceDigestSha256, directoryRows }) => ({ sourceDigestSha256, directoryRows });
  return {
    schema: 'no-cost-ai.catalog-diff.v1',
    caveat,
    before: metadata(before),
    after: metadata(after),
    counts,
    totalChanges: changes.length,
    truncated: changes.length > limit,
    changes: changes.slice(0, limit),
  };
}

function sameSnapshotIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino && left.size === right.size &&
    left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}

function readLocalSnapshot(path) {
  // Explicit regular local files only. No directory reads, URL handling,
  // implicit history fetch, final-component symlink reads or unbounded input.
  if (typeof path !== 'string' || !path || path.length > 4096 || path.includes('\0') ||
      /^[a-z][a-z\d+.-]*:\/\//i.test(path))
    throw new Error('Invalid local snapshot path');
  const expected = lstatSync(path, { bigint: true });
  if (!expected.isFile() || expected.isSymbolicLink() || expected.size > BigInt(MAX_SNAPSHOT_BYTES))
    throw new Error('Invalid snapshot file');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    if (!opened.isFile() || !sameSnapshotIdentity(expected, opened)) throw new Error('Snapshot changed before reading');
    const buffer = Buffer.alloc(MAX_SNAPSHOT_BYTES + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fstatSync(fd, { bigint: true });
    if (size > MAX_SNAPSHOT_BYTES || BigInt(size) !== opened.size || !sameSnapshotIdentity(opened, after))
      throw new Error('Snapshot changed during reading or exceeded input limit');
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, size));
  } finally {
    closeSync(fd);
  }
}

function main(argv) {
  const { values, tokens } = parseArgs({
    args: argv, strict: true, tokens: true, allowPositionals: false,
    options: { before: { type: 'string' }, after: { type: 'string' },
      limit: { type: 'string' }, help: { type: 'boolean' } },
  });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option' || seen.has(token.name)) throw new Error('Repeated or unsupported option');
    seen.add(token.name);
  }
  if (values.help) {
    if (seen.size !== 1) throw new Error('Use help on its own');
    console.log('Usage: node scripts/catalog-diff.cjs --before path --after path [--limit 1..100]');
    return;
  }
  if (!values.before || !values.after ||
      (values.limit !== undefined && !/^[1-9][0-9]{0,2}$/.test(values.limit)))
    throw new Error('Invalid catalog diff arguments');
  const limit = values.limit === undefined ? 50 : Number(values.limit);
  if (limit > 100) throw new Error('Invalid catalog diff limit');
  const report = diffCatalog(readLocalSnapshot(values.before), readLocalSnapshot(values.after), { limit });
  console.log(JSON.stringify(report, null, 2));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch {
    // Snapshot paths, raw claims and destinations can contain sensitive text.
    // Never include any of them in a failure diagnostic or partial report.
    console.error('Catalog comparison refused invalid local snapshots or arguments. No requests made.');
    process.exitCode = 1;
  }
}

module.exports = { diffCatalog };
