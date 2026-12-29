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

test('Runway free-plan listing is account-based, bounded, and cites reviewed official terms', () => {
  const content = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const sections = content.split(/^## Signup Required$/m);
  assert.equal(sections.length, 2);
  const media = section => {
    const parts = section.split(/^### Media Generation$/m);
    assert.equal(parts.length, 2);
    return parts[1].split(/^### /m)[0].split(/\r?\n/).filter(line => /^\| \[/.test(line));
  };
  const guestRows = media(sections[0]);
  const signupRows = media(sections[1]);
  assert.equal(guestRows.filter(line => /\[runwayml\.com\]/i.test(line)).length, 0);
  const runwayRows = signupRows.filter(line => /\[runwayml\.com\]/i.test(line));
  assert.equal(runwayRows.length, 1);
  const runway = runwayRows[0];
  assert.match(runway, /Eligible free accounts receive 125 credits once, with no renewal/);
  assert.match(runway, /free videos have a watermark/);
  assert.match(runway, /More credits require a paid plan/);
  assert.doesNotMatch(runway, /unlimited/i);
  const sources = links(runway);
  assert.ok(sources.includes('https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details'));
  assert.ok(sources.includes('https://help.runwayml.com/hc/en-us/articles/40521953538451-Where-are-my-Free-Credits'));
  assert.match(runway, /checked 2026-12-29/);
  assert.equal(guestRows.length, Number(content.match(/\| \[🎞️ Media\]\(#media-generation\)\s*\| (\d+)/)[1]));
  assert.equal(signupRows.length, Number(content.match(/\| \[🎞️ Media\]\(#media-generation-1\)\s*\| (\d+)/)[1]));
});

test('Ollama no-signup listing is local-only and distinguishes metered hosted usage', () => {
  const content = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const [guest, signup] = content.split(/^## Signup Required$/m);
  assert.ok(signup);
  const rows = guest.split(/^### Developer APIs & Platforms$/m)[1].split(/^---$/m)[0]
    .split(/\r?\n/).filter(line => /^\| \[/.test(line));
  const ollama = rows.filter(line => /^\| \[ollama\.com\]/.test(line));
  assert.equal(ollama.length, 1);
  assert.match(ollama[0], /Local inference has no Ollama subscription or per-token charge; hardware and electricity costs remain/);
  assert.match(ollama[0], /Cloud requires sign-in and hosted usage is priced per token: do not assume it is free/);
  assert.doesNotMatch(ollama[0], /unlimited.*cloud/i);
  const sources = links(ollama[0]);
  assert.ok(sources.includes('https://ollama.com/pricing'));
  assert.ok(sources.includes('https://docs.ollama.com/quickstart'));
  assert.match(ollama[0], /checked 2026-12-29/);
  assert.equal(rows.length, Number(content.match(/\| \[🔧 APIs\]\(#developer-apis--platforms\)\s*\| (\d+)/)[1]));
});
