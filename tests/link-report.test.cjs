'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PassThrough } = require('node:stream');
const root = path.join(__dirname, '..');
const yaml = fs.readFileSync(path.join(root, '.github/workflows/link-checker.yml'), 'utf8');
const embedded = /cat > check-links\.js << 'EOF'\n([\s\S]*?)\n        EOF/.exec(yaml);
assert.ok(embedded, 'the actual executable workflow checker must be tested');
const source = embedded[1].replace(/^ {8}/gm, '');

// Execute the exact embedded checker with only fake replies and in-memory
// report/output files. An unexpected import is an immediate test failure.
async function simulate(reply, redirectedTo) {
  const url = 'https://fixture.invalid/listing';
  let report, outputs = '', calls = 0;
  const bodies = [], requestOptions = [], logs = [];
  const fakeFs = {
    readFileSync(p) { assert.equal(p, 'README.md'); return 'fixture'; },
    writeFileSync(p, data) { assert.equal(p, 'link-check-report.json'); report = JSON.parse(data); },
    appendFileSync(p, data) { assert.equal(p, 'fake-output'); outputs += data; },
  };
  const fakeAxios = { async get(target, options) {
    calls++;
    assert.equal(target, url);
    requestOptions.push(options);
    if (reply instanceof Error) {
      if (reply.response) {
        const body = new PassThrough();
        bodies.push(body);
        throw Object.assign(new Error(reply.message), reply, { response: { ...reply.response, data: body } });
      }
      throw reply;
    }
    const body = new PassThrough();
    bodies.push(body);
    return { status: reply, data: body, request: { res: { responseUrl: redirectedTo || url } } };
  }};
  await vm.runInNewContext(source, {
    require(id) {
      if (id === 'fs') return fakeFs;
      if (id === 'axios') return fakeAxios;
      if (id === 'markdown-link-extractor') return () => [url];
      if (id === './scripts/link-health.cjs') return require(path.join(root, 'scripts/link-health.cjs'));
      throw new Error('unexpected dependency: ' + id);
    },
    console: { log(...values) { logs.push(values.join(" ")); }, error(...values) { logs.push(values.join(" ")); } },
    AbortSignal,
    process: { env: { GITHUB_OUTPUT: 'fake-output' }, exit(code) { throw Error('exit ' + code); } },
    setTimeout(fn) { fn(); },
  });
  assert.equal(report.summary.totalChecked, 1);
  assert.ok(calls >= 1 && calls <= 2);
  // Assert outside the production error handler; it must not turn a bad
  // test option into an ordinary simulated network failure.
  for (const options of requestOptions) {
    assert.equal(options.responseType, 'stream');
    assert.equal(options.decompress, false);
    assert.equal(options.headers['Accept-Encoding'], 'identity');
    assert.equal(options.timeout, 20000);
    assert.ok(options.signal instanceof AbortSignal);
  }
  for (const body of bodies) assert.equal(body.destroyed, true, 'response stream released at headers');
  return { report, outputs, logs };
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

test('a rejected response body is also released and never counted as successful', async () => {
  const err = Object.assign(new Error('synthetic timeout'), { code: 'ECONNABORTED', response: { status: 503 } });
  const { report } = await simulate(err);
  assert.equal(report.summary.successful, 0);
  assert.equal(report.timeoutLinks.length, 1);
});
test('the total-attempt deadline is reported as a timeout rather than a dead link', async () => {
  const err = Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' });
  const { report } = await simulate(err);
  assert.equal(report.timeoutLinks.length, 1);
  assert.equal(report.brokenLinks.length, 0);
});

test('supported runtime and credential/lifecycle safeguards remain enabled', () => {
  assert.match(yaml, /uses: actions\/checkout@v4\n      with:\n        persist-credentials: false/);
  assert.match(yaml, /node-version: '22\.24\.0'/);
  assert.match(yaml, /^        npm install --ignore-scripts --no-audit --no-fund axios markdown-link-extractor$/m);
  assert.doesNotMatch(yaml, /^        npm install axios cheerio/m);
});

test('DNS and connection errors are unverified, not confirmed broken resources or public issue triggers', async () => {
  for (const code of ['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ERR_NETWORK']) {
    const marker = 'synthetic-remote-diagnostic-do-not-publish';
    const {report, outputs, logs} = await simulate(Object.assign(new Error(marker), {code}));
    assert.equal(report.summary.successful,0);
    assert.equal(report.summary.broken,0);
    assert.equal(report.httpWarningLinks.length,1);
    assert.match(outputs,/broken_count=0(?:\n|$)/);
    assert.match(outputs,/warning_count=1(?:\n|$)/);
    assert.ok(![JSON.stringify(report),outputs,logs.join('\n')].some(text=>text.includes(marker)));
  }
});
test('TLS and redirect diagnostics do not relay raw remote text', async () => {
  for (const [code, group] of [
    ['CERT_HAS_EXPIRED','certificateWarningLinks'],
    ['ERR_FR_TOO_MANY_REDIRECTS','redirectLoopLinks'],
    ['ECONNABORTED','timeoutLinks'],
  ]) {
    const marker='synthetic-sensitive-provider-detail';
    const {report,logs}=await simulate(Object.assign(new Error(marker),{code}));
    assert.equal(report[group].length,1);
    assert.equal(report.brokenLinks.length,0);
    assert.ok(!JSON.stringify(report).includes(marker));
    assert.ok(!logs.join('\n').includes(marker));
  }
});
test('redirect responses retain only an indicator, not destination credentials or path', async () => {
  for (const status of [200,404,429]) {
    const privateDestination = 'https://redirect.invalid/path?opaque=synthetic-private-token';
    const {report,logs}=await simulate(status,privateDestination);
    const group = status===200 ? 'successfulLinks' : status===404 ? 'brokenLinks' : 'httpWarningLinks';
    assert.equal(report[group][0].redirected,true);
    assert.ok(!JSON.stringify(report).includes('synthetic-private-token'));
    assert.ok(!logs.join('\n').includes('synthetic-private-token'));
  }
  const {report}=await simulate(200);
  assert.equal(report.successfulLinks[0].redirected,false);
});
