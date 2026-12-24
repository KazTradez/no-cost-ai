'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const https = require('node:https');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { publicHttpsUrl, isPublicIPv4, getPublicHttps } = require('../scripts/public-https.cjs');

// Every DNS answer and request is an inert fixture. Even the public-looking
// address is only a string supplied to our mocked request implementation.
const FIRST = '93.184.216.34';
const SECOND = '8.8.8.8';
const policy = { code: 'OUTBOUND_POLICY' };
const makeRows = address => [{ address, family: 4 }];
function fixture(replies, resolveTo = () => makeRows(FIRST)) {
  const requests = [], resolutions = [], bodies = [];
  const resolve = async (host, options) => {
    resolutions.push({ host, options });
    assert.equal(options.family, 4);
    assert.equal(options.all, true);
    return resolveTo(host);
  };
  const request = (options, callback) => {
    const i = requests.push(options) - 1;
    const req = new EventEmitter();
    req.destroy = err => { if (err) queueMicrotask(() => req.emit('error', err)); };
    queueMicrotask(() => {
      const reply = replies[i];
      assert.ok(reply, 'unexpected request');
      const response = new PassThrough();
      response.statusCode = reply.status;
      response.headers = reply.location === undefined ? {} : { location: reply.location };
      if (reply.rawHeaders) response.rawHeaders = reply.rawHeaders;
      bodies.push(response);
      callback(response);
    });
    return req;
  };
  return { resolve, request, resolutions, requests, bodies };
}
function closed(bodies) {
  assert.ok(bodies.every(body => body.destroyed));
}
const go = (url, f) => getPublicHttps(url, { resolve: f.resolve, request: f.request, signal: AbortSignal.timeout(2000) });

test('public HTTPS parser permits DNS hosts and strips fragments', () => {
  const url = publicHttpsUrl('https://fixture.invalid:443/listing#ignored');
  assert.equal(url.href, 'https://fixture.invalid/listing');
});
test('unsafe source URLs are policy warnings before resolution', () => {
  for (const url of [
    'http://fixture.invalid/listing',
    'https://user:synthetic@fixture.invalid/',
    'https://fixture.invalid:8443/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://localhost/',
    'https://host.local/',
    'https://fixture.invalid/\n',
    'not a URL',
  ]) assert.throws(() => publicHttpsUrl(url), policy);
});
test('only conservative public IPv4 addresses are accepted', () => {
  assert.equal(isPublicIPv4(FIRST), true);
  for (const address of [
    '0.0.0.0','10.0.0.1','100.64.0.1','127.0.0.1','169.254.1.1',
    '172.16.0.1','192.0.0.1','192.0.2.1','192.88.99.1','192.168.0.1',
    '198.18.0.1','198.51.100.1','203.0.113.1','224.0.0.1','240.0.0.1',
    '255.255.255.255','::1','fc00::1','::ffff:10.0.0.1','invalid',
  ]) assert.equal(isPublicIPv4(address), false, address);
});
test('unavailable, mixed, nonpublic, IPv6 or oversized DNS answers refuse all socket creation', async () => {
  for (const answers of [
    [], makeRows('127.0.0.1'),
    [...makeRows(FIRST), ...makeRows('10.0.0.1')],
    [{address:'2001:db8::1',family:6}],
    Array.from({length:33},()=>({address:FIRST,family:4})),
  ]) {
    const f = fixture([], () => answers);
    await assert.rejects(go('https://fixture.invalid/', f), policy);
    assert.equal(f.requests.length, 0);
  }
});
test('direct target is pinned while TLS identity remains the original DNS host', async () => {
  const f = fixture([{ status: 200 }]);
  const result = await getPublicHttps('https://fixture.invalid/a?b=c#x', {
    resolve: f.resolve, request: f.request, signal: AbortSignal.timeout(2000),
    headers: { Authorization: 'synthetic', Cookie: 'synthetic', Host: 'wrong.invalid', 'User-Agent': 'fixture' },
  });
  assert.deepEqual(result, {status:200,redirected:false});
  const opt = f.requests[0];
  assert.equal(opt.hostname, FIRST);
  assert.equal(opt.servername, 'fixture.invalid');
  assert.equal(opt.headers.Host, 'fixture.invalid');
  assert.equal(opt.path, '/a?b=c');
  assert.equal(opt.port, 443);
  assert.equal(opt.family, 4);
  let laterLookup;
  opt.lookup('fixture.invalid', {}, err => { laterLookup = err; });
  assert.equal(laterLookup.code, 'OUTBOUND_POLICY');
  assert.equal(opt.rejectUnauthorized, true);
  assert.notEqual(opt.agent, https.globalAgent);
  assert.equal(opt.headers.Authorization, undefined);
  assert.equal(opt.headers.Cookie, undefined);
  assert.equal(opt.checkServerIdentity('unrelated', {subjectaltname:'DNS:fixture.invalid'}), undefined);
  assert.ok(opt.checkServerIdentity('unrelated', {subjectaltname:'DNS:wrong.invalid'}) instanceof Error);
  closed(f.bodies);
});
test('relative and new-host redirects independently resolve and pin each hop', async () => {
  const f = fixture([
    {status:302,location:'/next'},
    {status:307,location:'https://other.invalid/final?opaque=fixture'},
    {status:204},
  ], host => makeRows(host === 'other.invalid' ? SECOND : FIRST));
  assert.deepEqual(await go('https://fixture.invalid/', f), {status:204,redirected:true});
  assert.deepEqual(f.resolutions.map(x=>x.host), ['fixture.invalid','fixture.invalid','other.invalid']);
  assert.deepEqual(f.requests.map(x=>x.hostname), [FIRST,FIRST,SECOND]);
  assert.deepEqual(f.requests.map(x=>x.servername), ['fixture.invalid','fixture.invalid','other.invalid']);
  assert.deepEqual(f.requests.map(x=>x.path), ['/','/next','/final?opaque=fixture']);
  closed(f.bodies);
});
test('downgrade and invalid redirect are refused without another lookup', async () => {
  for (const location of ['http://other.invalid/', 'https://name:synthetic@other.invalid/', 'https://other.invalid:8443/']) {
    const f = fixture([{ status:302, location }]);
    await assert.rejects(go('https://fixture.invalid/', f), policy);
    assert.equal(f.resolutions.length,1);
    assert.equal(f.requests.length,1);
    closed(f.bodies);
  }
});
test('re-resolved redirect with private answer cannot create a second socket', async () => {
  const f = fixture([{status:302,location:'/next'}], () => {
    // Only a local mock answer changes, not actual DNS.
    return makeRows(f.resolutions.length === 1 ? FIRST : '10.0.0.1');
  });
  await assert.rejects(go('https://fixture.invalid/', f), policy);
  assert.equal(f.resolutions.length,2);
  assert.equal(f.requests.length,1);
  closed(f.bodies);
});
test('redirect loop and maximum redirects are bounded', async () => {
  const looping = fixture([{status:302,location:'/'}]);
  await assert.rejects(go('https://fixture.invalid/', looping), {code:'ERR_FR_TOO_MANY_REDIRECTS'});
  assert.equal(looping.requests.length, 1);
  const capped = fixture(Array.from({length:11}, (_,i)=>({status:302,location:'/p'+i})));
  await assert.rejects(go('https://fixture.invalid/', capped), {code:'ERR_FR_TOO_MANY_REDIRECTS'});
  assert.equal(capped.requests.length,11);
  closed(capped.bodies);
});
test('multiple redirect destinations are refused rather than guessed', async () => {
  const f = fixture([{status:302,location:'/first',rawHeaders:['Location','/first','Location','/second']}]);
  await assert.rejects(go('https://fixture.invalid/', f), policy);
  assert.equal(f.requests.length,1);
  closed(f.bodies);
});
test('deadline during lookup prevents all request creation', async () => {
  const controller = new AbortController();
  let count = 0;
  const promise = getPublicHttps('https://fixture.invalid/', {
    signal: controller.signal,
    resolve: async () => new Promise(() => {}),
    request() { count++; throw Error('unexpected socket'); },
  });
  queueMicrotask(() => controller.abort());
  await assert.rejects(promise, {code:'ABORT_ERR'});
  assert.equal(count,0);
});
