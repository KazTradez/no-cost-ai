'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readLocalSnapshot } = require('../scripts/local-snapshot.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-input-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts'));
  for (const name of ['catalog-find.cjs', 'directory-links.cjs', 'local-snapshot.cjs'])
    fs.copyFileSync(path.join(__dirname, '..', 'scripts', name), path.join(root, 'scripts', name));
  const readme = path.join(root, 'README.md');
  const run = () => spawnSync(process.execPath, [path.join(root, 'scripts', 'catalog-find.cjs')], { encoding: 'utf8' });
  return { root, readme, run };
}
const valid = Buffer.from('## No Signup Required\n### Chat Interfaces\n| Link | Free Models | Limits |\n| --- | --- | --- |\n| [Synthetic](https://example.invalid/) | Test | Cap |\n## Signup Required\n');

test('discovery reports exact source digest for valid UTF-8 including BOM and CRLF', t => {
  const { readme, run } = fixture(t);
  // A BOM outside the heading is retained in the hash, just as CRLF is.
  const bytes = Buffer.concat([Buffer.from([0xef,0xbb,0xbf]), Buffer.from('\n'), Buffer.from(valid.toString().replace(/\n/g, '\r\n'))]);
  fs.writeFileSync(readme, bytes);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.matchedRows, 1);
  assert.equal(report.sourceDigestSha256, createHash('sha256').update(bytes).digest('hex'));
});

test('discovery refuses malformed UTF-8 instead of hashing a replacement string', t => {
  const { readme, run } = fixture(t);
  fs.writeFileSync(readme, Buffer.concat([valid, Buffer.from([0xff])]));
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /No requests made/);
});

test('discovery rejects oversized implicit README before parsing', t => {
  const { readme, run } = fixture(t);
  fs.writeFileSync(readme, Buffer.alloc(1024*1024+1, 32));
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
});

test('discovery refuses an implicit README pointing at a different file', t => {
  const { root, readme, run } = fixture(t);
  const other = path.join(root, 'unrelated.txt');
  fs.writeFileSync(other, valid);
  try { fs.symlinkSync(other, readme, 'file'); }
  catch (error) { if (['EPERM','EACCES','ENOSYS'].includes(error.code)) return t.skip('Symlink creation unavailable'); throw error; }
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
});

test('implicit README must be single-link; explicit selected diff snapshot retains existing hardlink support', t => {
  const { root, readme, run } = fixture(t);
  const other = path.join(root, 'selected.txt');
  fs.writeFileSync(other, valid);
  try { fs.linkSync(other, readme); }
  catch (error) { if (['EPERM','EACCES','ENOSYS','ENOTSUP'].includes(error.code)) return t.skip('Hardlink creation unavailable'); throw error; }
  assert.equal(readLocalSnapshot(other), valid.toString('utf8'));
  assert.throws(() => readLocalSnapshot(readme, { singleLink: true }), /Invalid snapshot file/);
  const result = run();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
});
