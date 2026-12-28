'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PassThrough } = require('node:stream');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const root = path.join(__dirname, '..');
const yaml = fs.readFileSync(path.join(root, '.github/workflows/link-checker.yml'), 'utf8');
const embedded = /cat > check-links\.js << 'EOF'\n([\s\S]*?)\n        EOF/.exec(yaml);
assert.ok(embedded, 'the actual executable workflow checker must be tested');
const source = embedded[1].replace(/^ {8}/gm, '');

// Execute the exact embedded checker with only fake replies and in-memory
// report/output files. An unexpected import is an immediate test failure.
async function simulate(reply, redirectedTo, fixture = {}) {
  const url = fixture.url || 'https://fixture.invalid/listing';
  const publicHttps = require(path.join(root, 'scripts/public-https.cjs'));
  let report, outputs = '', calls = 0;
  const bodies = [], requestOptions = [], resolutions = [], logs = [];
  const fakeFs = {
    readFileSync(p) { assert.equal(p, 'README.md'); return fixture.markdown ?? '[Fixture](' + url + ')'; },
    writeFileSync(p, data) { assert.equal(p, 'link-check-report.json'); report = JSON.parse(data); },
    appendFileSync(p, data) { assert.equal(p, 'fake-output'); outputs += data; },
  };
  const fakeResolver = async (host, options) => {
    resolutions.push({ host, options });
    return fixture.resolve ? fixture.resolve(host) : [{ address: '93.184.216.34', family: 4 }];
  };
  const fakeRequest = (options, onResponse) => {
    calls++;
    requestOptions.push(options);
    const req = new EventEmitter();
    req.destroy = err => { if (err) queueMicrotask(() => req.emit('error', err)); };
    queueMicrotask(() => {
      if (reply instanceof Error) {
        req.emit('error', reply);
        return;
      }
      const body = new PassThrough();
      bodies.push(body);
      const redirect = redirectedTo && calls === 1;
      body.statusCode = redirect ? 302 : reply;
      body.headers = redirect ? { location: redirectedTo } : {};
      onResponse(body);
    });
    return req;
  };
  await vm.runInNewContext(source, {
    require(id) {
      if (id === 'fs') return fakeFs;
      if (id === './scripts/directory-links.cjs') return require(path.join(root, 'scripts/directory-links.cjs'));
      if (id === './scripts/link-health.cjs') return require(path.join(root, 'scripts/link-health.cjs'));
      if (id === './scripts/public-https.cjs') return {
        publicHttpsUrl: publicHttps.publicHttpsUrl,
        getPublicHttps: (target, options) => publicHttps.getPublicHttps(target, {
          ...options, resolve: fakeResolver, request: fakeRequest,
        }),
      };
      throw new Error('unexpected dependency: ' + id);
    },
    console: { log(...values) { logs.push(values.join(" ")); }, error(...values) { logs.push(values.join(" ")); } },
    AbortSignal,
    process: { env: { GITHUB_OUTPUT: 'fake-output' }, exit(code) { throw Error('exit ' + code); } },
    setTimeout(fn) { fn(); },
  });
  assert.equal(report.summary.totalChecked, 1);
  if (fixture.expectedRequests !== undefined) assert.equal(calls, fixture.expectedRequests);
  else assert.ok(calls >= 1 && calls <= 4);
  // Assert actual direct connection options outside the error handler.
  for (const { options } of resolutions) {
    assert.equal(options.family, 4);
    assert.equal(options.all, true);
    assert.equal(options.verbatim, true);
  }
  for (const options of requestOptions) {
    assert.equal(options.hostname, '93.184.216.34', 'TCP target is the pinned validated address');
    assert.equal(options.headers.Host, options.servername);
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.family, 4);
    assert.equal(options.port, 443);
    assert.equal(options.method, 'GET');
    assert.equal(options.headers['Accept-Encoding'], 'identity');
    assert.equal(options.timeout, 20000);
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(options.agent instanceof https.Agent);
    assert.notEqual(options.agent, https.globalAgent);
    assert.equal(typeof options.checkServerIdentity, 'function');
  }
  for (const body of bodies) assert.equal(body.destroyed, true, 'response stream released at headers');
  return { report, outputs, logs, calls, resolutions };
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

test('a non-success HTTP response body is also released and never counted as successful', async () => {
  const { report } = await simulate(503);
  assert.equal(report.summary.successful, 0);
  assert.equal(report.httpWarningLinks.length, 1);
});
test('the total-attempt deadline is reported as a timeout rather than a dead link', async () => {
  const err = Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' });
  const { report } = await simulate(err);
  assert.equal(report.timeoutLinks.length, 1);
  assert.equal(report.brokenLinks.length, 0);
});

test('supported runtime and credential/lifecycle safeguards remain enabled', () => {
  assert.match(yaml, /uses: actions\/checkout@[a-f0-9]{40} # v\d+\.\d+\.\d+\n      with:\n        persist-credentials: false/);
  assert.match(yaml, /node-version: '24\.24\.0'/);
  assert.doesNotMatch(yaml, /\bnpm\s+(?:install|init|ci)\b/);
  assert.match(yaml, /require\('\.\/scripts\/directory-links\.cjs'\)/);
  assert.doesNotMatch(yaml, /require\('axios'\)/);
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

test('non-HTTPS and rejected credential-bearing source links never reach DNS or transport', async () => {
  for (const url of ['http://fixture.invalid/listing', 'https://name:synthetic-private-token@fixture.invalid/listing']) {
    const { report, outputs, logs, resolutions } = await simulate(200, undefined, { url, expectedRequests: 0 });
    assert.equal(resolutions.length, 0);
    assert.equal(report.summary.broken, 0);
    assert.equal(report.httpWarningLinks.length, 1);
    assert.equal(report.httpWarningLinks[0].url, '[refused link]');
    assert.equal(report.httpWarningLinks[0].sourceIndex, 1);
    assert.match(outputs, /broken_count=0(?:\n|$)/);
    assert.ok(![JSON.stringify(report), logs.join(' ')].some(text => text.includes('synthetic-private-token')));
  }
});
test('a nonpublic DNS answer is warning-only and never reaches a request', async () => {
  const { report, outputs, resolutions } = await simulate(200, undefined, {
    expectedRequests: 0, resolve: () => [{ address: '10.0.0.1', family: 4 }],
  });
  assert.equal(resolutions.length, 1, 'policy refusal is not retried');
  assert.equal(report.summary.broken, 0);
  assert.equal(report.httpWarningLinks.length, 1);
  assert.match(outputs, /broken_count=0(?:\n|$)/);
});
test('redirect to a nonpublic resolution never reaches the second request or discloses its path', async () => {
  const { report, logs, resolutions } = await simulate(404, 'https://redirect.invalid/synthetic-private-token', {
    expectedRequests: 1,
    resolve: host => [{ address: host === 'redirect.invalid' ? '10.0.0.1' : '93.184.216.34', family: 4 }],
  });
  assert.equal(resolutions.length, 2);
  assert.equal(report.summary.broken, 0);
  assert.equal(report.httpWarningLinks.length, 1);
  assert.ok(!JSON.stringify(report).includes('synthetic-private-token'));
  assert.ok(!logs.join(' ').includes('synthetic-private-token'));
});

test('unsupported directory format aborts before any request or partial report', async () => {
  let lookedUp = 0;
  await assert.rejects(simulate(200, undefined, {
    markdown: '[valid](https://fixture.invalid/valid)\nhttps://fixture.invalid/raw',
    resolve: () => { lookedUp++; return []; },
  }), /exit 1/);
  assert.equal(lookedUp, 0);
});

test('only immutable full-commit action references and a patched Node runtime are used', () => {
  const refs = [...yaml.matchAll(/^\s*uses:\s+(\S+)/gm)].map(match => match[1]);
  assert.equal(refs.length, 4);
  assert.deepEqual(refs.map(ref => ref.split('@')[0]), [
    'actions/checkout', 'actions/setup-node', 'actions/upload-artifact', 'actions/github-script',
  ]);
  for (const ref of refs) assert.match(ref, /@\p{ASCII_Hex_Digit}{40}$/u);
  assert.match(yaml, /^        node-version: '24\.24\.0'$/m);
  assert.match(yaml, /^        package-manager-cache: false$/m);
  assert.match(yaml, /^        persist-credentials: false$/m);
  assert.match(yaml, /^        if-no-files-found: error$/m);
});
