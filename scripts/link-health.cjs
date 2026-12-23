'use strict';

// Classify only the final HTTP response, not pricing, availability of a
// model, or sign-in requirements. A block/rate-limit is not a dead link.
function httpVerdict(status) {
  if (Number.isInteger(status) && status >= 200 && status < 300)
    return { kind: 'available', note: 'Final HTTP response was 2xx' };
  if (status === 404 || status === 410)
    return { kind: 'missing', note: 'The server reported the listed resource missing' };
  return { kind: 'unverified', note: 'Access not verified from this runner' };
}
module.exports = { httpVerdict };
