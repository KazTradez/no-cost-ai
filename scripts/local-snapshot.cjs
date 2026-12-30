'use strict';

// Shared bounded local snapshot reader; never fetch URLs or decode invalid UTF-8.
const { constants, closeSync, fstatSync, lstatSync, openSync, readSync } = require('node:fs');
const { TextDecoder } = require('node:util');
const MAX_SNAPSHOT_BYTES = 1024 * 1024;

function sameSnapshotIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino && left.size === right.size &&
    left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs && left.nlink === right.nlink;
}

function readLocalSnapshot(path, { singleLink = false } = {}) {
  // Explicit regular local files only. No directory reads, URL handling,
  // implicit history fetch, final-component symlink reads or unbounded input.
  if (typeof path !== 'string' || !path || path.length > 4096 || path.includes('\0') ||
      /^[a-z][a-z\d+.-]*:\/\//i.test(path))
    throw new Error('Invalid local snapshot path');
  const expected = lstatSync(path, { bigint: true });
  if (!expected.isFile() || expected.isSymbolicLink() || (singleLink && expected.nlink !== 1n) || expected.size > BigInt(MAX_SNAPSHOT_BYTES))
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


module.exports = { readLocalSnapshot };
