'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const links = input => require('../scripts/directory-links.cjs').extractDirectoryLinks(input);

test('workflow parser is first-party and installs no mutable npm graph', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/link-checker.yml'), 'utf8');
  assert.doesNotMatch(workflow, /\bnpm\s+(?:install|init|ci)\b/);
  assert.match(workflow, /require\('\.\/scripts\/directory-links\.cjs'\)/);
  assert.doesNotMatch(workflow, /markdown-link-extractor/);
});

test('inline links/images, deduplication and whitespace retain exact destinations', () => {
  assert.deepEqual(links([
    '[one](https://fixture.invalid/a%28b%29#fragment)',
    '![badge](https://fixture.invalid/badge )',
    '[again](https://fixture.invalid/a%28b%29#fragment)',
    '[insecure listing](http://fixture.invalid/c)',
    '[local](#part)',
    '[`label`](https://fixture.invalid/code-label)',
  ].join('\n')), [
    'https://fixture.invalid/a%28b%29#fragment',
    'https://fixture.invalid/badge',
    'http://fixture.invalid/c',
    'https://fixture.invalid/code-label',
  ]);
});

test('unsupported or ambiguous external URL syntax refuses the complete directory', () => {
  const marker = 'synthetic-private-marker';
  const url = 'https://fixture.invalid/' + marker;
  for (const text of [
    url, '<' + url + '>', '[ref]: ' + url,
    '<a href="' + url + '">link</a>',
    '[x](' + url + '(part))', '[x](' + url + ' "title")',
    '`[x](' + url + ')`', '<!-- [x](' + url + ') -->',
    '```\n[x](' + url + ')\n```',
    '\\[x](' + url + ')', '[x](' + url + '`masked`)',
    '<!--\n[x](' + url + ')\n-->',
  ]) {
    assert.throws(() => links('[valid](https://fixture.invalid/valid)\n' + text), err => {
      assert.match(err.message, /External directory links/);
      assert.ok(!err.message.includes(marker));
      return true;
    });
  }
});

test('oversized directory or excessive link occurrences fails closed', () => {
  assert.throws(() => links('x'.repeat(1024 * 1024 + 1)), /input limit/);
  assert.throws(() => links('[fixture](https://fixture.invalid/a)\n'.repeat(513)), /count exceeds/);
});

test('tracked README is in the supported link syntax', () => {
  const content = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const listed = links(content);
  assert.ok(listed.length > 0);
  assert.equal(listed.length, new Set(listed).size);
});
