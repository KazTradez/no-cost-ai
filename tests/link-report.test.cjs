'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const yaml = fs.readFileSync(path.join(root, '.github/workflows/link-checker.yml'), 'utf8');
const embedded = /cat > check-links\.js << 'EOF'\n([\s\S]*?)\n        EOF/.exec(yaml);
assert.ok(embedded, 'the actual executable workflow checker must be tested');
const source = embedded[1].replace(/^ {8}/gm, '');

// Execute the exact embedded checker with only fake replies and in-memory
// report/output files. An unexpected import is an immediate test failure.
async function simulate(reply) {
  const url = 'https://fixture.invalid/listing';
  let report, outputs = '', calls = 0;
  const fakeFs = {
    readFileSync(p) { assert.equal(p, 'README.md'); return 'fixture'; },
    writeFileSync(p, data) { assert.equal(p, 'link-check-report.json'); report = JSON.parse(data); },
    appendFileSync(p, data) { assert.equal(p, 'fake-output'); outputs += data; },
  };
  const fakeAxios = { async get(target) {
    calls++;
    assert.equal(target, url);
    if (reply instanceof Error) throw reply;
    return { status: reply, request: { res: { responseUrl: url } } };
  }};
  await vm.runInNewContext(source, {
    require(id) {
      if (id === 'fs') return fakeFs;
      if (id === 'axios') return fakeAxios;
      if (id === 'markdown-link-extractor') return () => [url];
      if (id === './scripts/link-health.cjs') return require(path.join(root, 'scripts/link-health.cjs'));
      throw new Error('unexpected dependency: ' + id);
    },
    console: { log() {}, error() {} },
    process: { env: { GITHUB_OUTPUT: 'fake-output' }, exit(code) { throw Error('exit ' + code); } },
    setTimeout(fn) { fn(); },
  });
  assert.equal(report.summary.totalChecked, 1);
  assert.ok(calls >= 1 && calls <= 2);
  return { report, outputs };
}
for (const [status, group] of [
  [200, 'successfulLinks'], [204, 'successfulLinks'], [301, 'httpWarningLinks'],
  [401, 'httpWarningLinks'], [403, 'httpWarningLinks'], [404, 'brokenLinks'],
  [410, 'brokenLinks'], [429, 'httpWarningLinks'], [500, 'httpWarningLinks'],
  [503, 'httpWarningLinks'],
]) {
  test('HTTP ' + status + ' has one honest report category', async () => {
    const { report, outputs } = await simulate(status);
    assert.equal(report[group]?.length, 1);
    assert.equal(report.summary.successful, Number(group === 'successfulLinks'));
    assert.equal(report.summary.broken, Number(group === 'brokenLinks'));
    assert.match(outputs, new RegExp('warning_count=' + Number(group === 'httpWarningLinks') + '(?:\\n|$)'));
  });
}
test('an unparsed response cannot count as verified accessible', async () => {
  const err = Object.assign(new Error('header overflow'), { code: 'HPE_HEADER_OVERFLOW' });
  const { report, outputs } = await simulate(err);
  assert.equal(report.summary.successful, 0);
  assert.equal(report.httpWarningLinks.length, 1);
  assert.match(outputs, /warning_count=1(?:\n|$)/);
});
test('TLS error stays a warning; no successful response claimed', async () => {
  const err = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
  const { report, outputs } = await simulate(err);
  assert.equal(report.summary.successful, 0);
  assert.equal(report.certificateWarningLinks.length, 1);
  assert.match(outputs, /warning_count=1(?:\n|$)/);
});
test('review refs are excluded before the external scan; dispatch also has a default-ref guard', () => {
  assert.match(yaml, /^  push:\n(?:    #[^\n]*\n)*    branches: \[main\]\n    paths:/m);
  assert.match(yaml, /^  check-links:\n(?:    #[^\n]*\n)*    if: github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\)\n    runs-on:/m);
});
