'use strict';

// The directory deliberately supports a small, explicit Markdown subset.
// Anything external outside that syntax is refused rather than silently
// missing a listing or probing a URL from prose, comments or code examples.
const MAX_README_BYTES = 1024 * 1024;
const MAX_LINK_OCCURRENCES = 512;
const SCHEME = /https?:\/\//gi;
const INLINE = /!?\[[^\[\]\r\n]{0,512}\]\([ \t]{0,32}(https?:\/\/[^\s()\[\]<>"'\\]{1,4088})[ \t]{0,32}\)/gi;

function unsafeFormat() {
  // Source text can contain credentials. Never include it in a diagnostic.
  return new Error('External directory links must use simple inline Markdown destinations; check the README format');
}

function schemeCount(text) {
  return (text.match(SCHEME) || []).length;
}

function visibleLine(line, state) {
  // Mask fenced examples, HTML comments and single-line inline code without changing
  // character positions. A URL inside any masked area is an error, not a link.
  const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (state.fence) {
    if (marker && marker[1][0] === state.fence[0] &&
        marker[1].length >= state.fence.length && !marker[2].trim()) state.fence = '';
    return ''.padEnd(line.length);
  }
  if (!state.comment && !state.ticks && marker) {
    state.fence = marker[1];
    return ''.padEnd(line.length);
  }
  const out = line.split('');
  const mask = (start, end) => {
    for (let i = start; i < end; i++) out[i] = ' ';
  };
  for (let i = 0; i < line.length;) {
    if (state.comment) {
      const end = line.indexOf('-->', i);
      if (end === -1) { mask(i, line.length); break; }
      mask(i, end + 3);
      i = end + 3;
      state.comment = false;
      continue;
    }
    if (!state.ticks && line.startsWith('<!--', i)) {
      state.comment = true;
      mask(i, i + 4);
      i += 4;
      continue;
    }
    if (line[i] === '`') {
      let end = i + 1;
      while (line[end] === '`') end++;
      const count = end - i;
      if (!state.ticks) state.ticks = count;
      else if (state.ticks === count) state.ticks = 0;
      mask(i, end);
      i = end;
      continue;
    }
    if (state.ticks) out[i] = ' ';
    i++;
  }
  return out.join('');
}

function extractDirectoryLinks(markdown, { preserveOccurrences = false } = {}) {
  if (typeof preserveOccurrences !== "boolean") throw unsafeFormat();
  if (typeof markdown !== 'string' || Buffer.byteLength(markdown, 'utf8') > MAX_README_BYTES)
    throw new Error('README exceeds the directory input limit');
  const matches = [];
  const state = { fence: '', comment: false, ticks: 0 };
  for (const line of markdown.split(/\r?\n/)) {
    // Directory rows and destinations are single-line; an unmatched backtick
    // in prose must not hide a later row. Fences and comments remain multiline.
    state.ticks = 0;
    const sourceOccurrences = schemeCount(line);
    const visible = visibleLine(line, state);
    const found = [...visible.matchAll(INLINE)];
    if (found.length !== sourceOccurrences || found.some(match => {
      const start = match.index;
      const destination = start + match[0].lastIndexOf('](');
      // Masking is permitted inside a label, never inside its destination.
      return (start > 0 && line[start - 1] === '\\') ||
        line.slice(destination, start + match[0].length) !== visible.slice(destination, start + match[0].length);
    })) throw unsafeFormat();
    for (const match of found) {
      if (matches.length >= MAX_LINK_OCCURRENCES) throw new Error('Directory link count exceeds the limit');
      matches.push(match[1]);
    }
  }
  return preserveOccurrences ? matches : [...new Set(matches)];
}

module.exports = { extractDirectoryLinks };
