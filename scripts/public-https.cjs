'use strict';

const { lookup } = require('node:dns/promises');
const https = require('node:https');
const tls = require('node:tls');
const { isIP } = require('node:net');

const MAX_URL = 4096;
const MAX_DNS_ANSWERS = 32;
const MAX_REDIRECTS = 10;
const ATTEMPT_MS = 20000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function checkError(code, note) {
  return Object.assign(new Error(note), { code });
}
function policyError() {
  // Do not include a rejected URL, resolved address, or redirect target.
  return checkError('OUTBOUND_POLICY', 'Public HTTPS safety policy refused the target');
}
function timeoutError() {
  return checkError('ABORT_ERR', 'Request deadline reached');
}

function publicHttpsUrl(raw, base) {
  // Reject ambiguous raw text before WHATWG normalization.
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_URL ||
      /[\s\\\x00-\x1f\x7f]/u.test(raw) ||
      (!base && !/^https:\/\//i.test(raw)) ||
      (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https:\/\//i.test(raw))) throw policyError();
  const authority = /^(?:[a-z][a-z0-9+.-]*:)?\/\/([^/?#]*)/i.exec(raw);
  if (authority?.[1].includes('@')) throw policyError();
  let url;
  try { url = new URL(raw, base); } catch { throw policyError(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw policyError();

  const host = url.hostname;
  // No literal IPv4/IPv6, single-label, unusual DNS suffix, or non-default
  // port. DNS names are canonicalized to ASCII by WHATWG URL.
  if (host.startsWith('[') || isIP(host) || host.length > 253 ||
      !host.includes('.') || host.endsWith('.') ||
      !host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
      /(?:^|\.)(?:localhost|local|internal|lan|onion|home\.arpa)$/i.test(host)) throw policyError();
  url.hash = ''; // Fragments are never part of the request.
  if (url.href.length > MAX_URL) throw policyError();
  return url;
}

// Conservative IPv4 global-address policy. Refuse all non-IPv4 answers,
// special-use, private, shared, loopback, link-local, documentation,
// benchmarking, multicast and reserved networks. IPv6-only destinations
// are deliberately unverified rather than risk a mapped/tunneled address.
function isPublicIPv4(address) {
  if (typeof address !== 'string' || isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

async function publicAddress(host, resolve, signal) {
  if (signal.aborted) throw timeoutError();
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(timeoutError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    // The resolver cannot always cancel name lookup. The race abandons the
    // result at the attempt deadline; there is no subsequent socket then.
    const answers = await Promise.race([
      Promise.resolve().then(() => {
        if (signal.aborted) throw timeoutError();
        return resolve(host, { family: 4, all: true, verbatim: true });
      }),
      aborted,
    ]);
    if (signal.aborted) throw timeoutError();
    if (!Array.isArray(answers) || answers.length === 0 || answers.length > MAX_DNS_ANSWERS ||
        answers.some(answer => !answer || answer.family !== 4 || !isPublicIPv4(answer.address))) throw policyError();
    return answers[0].address;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

function responseHeaders(url, address, headers, signal, request) {
  if (signal.aborted) return Promise.reject(timeoutError());
  return new Promise((resolve, reject) => {
    // An explicitly constructed, per-hop agent does not inherit a global
    // proxy agent or reuse a connection to another destination.
    const agent = new https.Agent({
      keepAlive: false,
      maxSockets: 1,
      proxyEnv: {}, // do not inherit an environment-configured proxy
    });
    let settled = false;
    const finish = (err, reply) => {
      if (settled) return;
      settled = true;
      agent.destroy();
      if (err) reject(err);
      else resolve(reply);
    };

    // Never pass authorization, cookies, a caller's Host, or other
    // arbitrary input as headers to a redirect destination.
    const outgoing = { Host: url.hostname, 'Accept-Encoding': 'identity' };
    for (const name of ['User-Agent', 'Accept', 'Accept-Language', 'Cache-Control', 'Pragma']) {
      const value = headers?.[name];
      if (typeof value === 'string' && value.length <= 512 && !/[\r\n]/.test(value)) outgoing[name] = value;
    }
    try {
      const req = request({
        // Pin the validated numeric address. No second DNS resolution can
        // choose a different address. The original hostname is still the
        // HTTP Host, SNI, and certificate identity.
        hostname: address,
        family: 4,
        // A literal address does not need a lookup. If a future transport
        // unexpectedly tries one, refuse rather than resolve a new target.
        lookup(_host, options, callback) {
          const done = typeof options === 'function' ? options : callback;
          done(policyError());
        },
        port: 443,
        servername: url.hostname,
        checkServerIdentity: (_, certificate) => tls.checkServerIdentity(url.hostname, certificate),
        rejectUnauthorized: true,
        path: url.pathname + url.search,
        method: 'GET',
        headers: outgoing,
        agent,
        signal,
        timeout: ATTEMPT_MS,
        maxHeaderSize: 16 * 1024,
      }, response => {
        response.once('error', err => finish(err));
        try {
          const locations = Array.isArray(response.rawHeaders)
            ? response.rawHeaders.filter((name, index) => index % 2 === 0 && name.toLowerCase() === 'location').length
            : 0;
          const reply = { status: response.statusCode, location: response.headers?.location };
          // The directory only needs status/headers. Do not read, buffer, or
          // decompress an arbitrary response body, including redirects.
          response.destroy();
          if (locations > 1 || Array.isArray(reply.location)) finish(policyError());
          else finish(null, reply);
        } catch (err) {
          response.destroy();
          finish(err);
        }
      });
      req.once('error', err => finish(err));
      req.once('timeout', () => req.destroy(timeoutError()));
    } catch (err) {
      finish(err);
    }
  });
}

// Resolver and request are injected only by inert offline tests. In the
// workflow they are Node's DNS and direct HTTPS functions. Each hop is
// independently parsed and resolved; no automatic redirects.
async function getPublicHttps(input, { signal, headers, resolve = lookup, request = https.get } = {}) {
  if (!signal) throw new Error('An overall attempt deadline is required');
  let url = publicHttpsUrl(input);
  const seen = new Set();
  for (let hops = 0; ; hops++) {
    if (signal.aborted) throw timeoutError();
    if (seen.has(url.href)) throw checkError('ERR_FR_TOO_MANY_REDIRECTS', 'Redirect loop');
    seen.add(url.href);
    const address = await publicAddress(url.hostname, resolve, signal);
    const reply = await responseHeaders(url, address, headers, signal, request);
    if (!REDIRECTS.has(reply.status) || reply.location === undefined) {
      return { status: reply.status, redirected: hops > 0 };
    }
    if (hops === MAX_REDIRECTS) throw checkError('ERR_FR_TOO_MANY_REDIRECTS', 'Redirect limit exceeded');
    url = publicHttpsUrl(reply.location, url);
  }
}

module.exports = { publicHttpsUrl, isPublicIPv4, getPublicHttps };
