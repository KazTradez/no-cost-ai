'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, truncateSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const api = () => require('../scripts/catalog-diff.cjs');
const header = '| Link | Free Models | Limits |\n| --- | --- | --- |';
const row = (label, destination, models='Model', limits='10 credits') =>
  '| ['+label+'](https://fixture.invalid/'+destination+') | '+models+' | '+limits+' |';
const catalog = (guest, signup = [], guestApi = []) => [
  '## No Signup Required','### Chat Interfaces',header,...guest,
  '### Developer APIs & Platforms',header,...guestApi,
  '## Signup Required','### Chat Interfaces',header,...signup,'## Contributing'
].join('\n');
const byLabel = (r,label) => r.changes.find(x=>x.listingLabel===label);
const digest = text=>createHash('sha256').update(text,'utf8').digest('hex');

test('reports changed claims and link destinations, adds/removes, and exact evidence without exposing URLs',()=>{
  const before=catalog([row('Alpha','old','Model A','10 credits'),row('Gone','gone'),row('Stable','stable')]);
  const after=catalog([row('Alpha','new','Model B','5 credits'),row('Stable','stable'),row('Added','added')]);
  const r=api().diffCatalog(before,after);
  assert.deepEqual(r.counts,{added:1,removed:1,changed:1,ambiguous:0,unchanged:1});
  assert.equal(r.before.sourceDigestSha256,digest(before));
  assert.equal(r.after.sourceDigestSha256,digest(after));
  assert.equal(r.before.directoryRows,3);
  assert.equal(r.after.directoryRows,3);
  assert.deepEqual(byLabel(r,'Alpha').changedFields,['modelsText','limitsText','linkDestinations']);
  assert.deepEqual(byLabel(r,'Alpha').before,[{sourceLine:5,sourceStatus:'directory-row-only'}]);
  assert.deepEqual(byLabel(r,'Alpha').after,[{sourceLine:5,sourceStatus:'directory-row-only'}]);
  assert.equal(byLabel(r,'Gone').type,'removed');
  assert.equal(byLabel(r,'Added').type,'added');
  assert.equal(r.totalChanges,3);
  assert.doesNotMatch(JSON.stringify(r),/https?:\/\/|fixture\.invalid|Model A|Model B|10 credits/);
  assert.match(r.caveat,/do not establish provider identity|unverified/i);
});

test('link-only changes including duplicate occurrences are visible without leaking destinations or destination digests',()=>{
  const prefix=row('Alpha','first','model [one](https://fixture.invalid/shared)','limit [two](https://fixture.invalid/shared)');
  const changed=row('Alpha','first','model [one](https://fixture.invalid/shared)','limit [two](https://fixture.invalid/first)');
  const r=api().diffCatalog(catalog([prefix]),catalog([changed]));
  assert.deepEqual(byLabel(r,'Alpha').changedFields,['linkDestinations']);
  assert.doesNotMatch(JSON.stringify(r),/fixture\.invalid|https?:\/\//);
});

test('an incomplete row changing to complete is explicitly flagged',()=>{
  const before=catalog([row('Alpha','same','Model','')]);
  const after=catalog([row('Alpha','same','Model','5 credits')]);
  const r=api().diffCatalog(before,after);
  const c=byLabel(r,'Alpha');
  assert.deepEqual(c.changedFields,['limitsText','sourceStatus']);
  assert.equal(c.before[0].sourceStatus,'incomplete-directory-row');
  assert.equal(c.after[0].sourceStatus,'directory-row-only');
});

test('same display label in distinct groups is not merged; relocation or renaming is remove/add',()=>{
  const before=catalog([row('Alpha','same'),row('Moved','m')],[row('Alpha','same')]);
  const after=catalog([row('Alpha','same')],[row('Alpha','same','Model','new claim')],[row('Moved','m')]);
  const r=api().diffCatalog(before,after);
  assert.equal(r.counts.unchanged,1);
  assert.equal(r.changes.filter(c=>c.listingLabel==='Alpha').length,1);
  assert.equal(byLabel(r,'Alpha').signupAsListed,'signup-listed');
  assert.deepEqual(r.changes.filter(c=>c.listingLabel==='Moved').map(c=>c.type).sort(),['added','removed']);
});

test('duplicate identities in the same group are ambiguous and never paired by row order',()=>{
  const before=catalog([row('Duplicate','first'),row('Duplicate','second'),row('Stable','s')]);
  const after=catalog([row('Duplicate','second'),row('Duplicate','first'),row('Stable','s')]);
  const r=api().diffCatalog(before,after);
  assert.equal(r.counts.ambiguous,1);
  assert.equal(r.counts.changed,0);
  assert.equal(r.counts.unchanged,1);
  assert.deepEqual(byLabel(r,'Duplicate').before.map(x=>x.sourceLine),[5,6]);
  assert.deepEqual(byLabel(r,'Duplicate').after.map(x=>x.sourceLine),[5,6]);
  assert.equal(byLabel(r,'Duplicate').changedFields,undefined);
});

test('line movement or CRLF alone does not invent a row change; other raw row edits are flagged',()=>{
  const old=catalog([row('Alpha','same'),row('Beta','same2')]);
  const moved='\n\n'+catalog([row('Beta','same2'),row('Alpha','same')]).replaceAll('\n','\r\n');
  const report=api().diffCatalog(old,moved);
  assert.equal(report.totalChanges,0);
  assert.equal(report.counts.unchanged,2);
  assert.notEqual(report.before.sourceDigestSha256,report.after.sourceDigestSha256);
  const formatted=old.replace('| Model |','|  Model  |');
  const diff=api().diffCatalog(old,formatted);
  assert.deepEqual(byLabel(diff,'Alpha').changedFields,['sourceRow']);
});

test('caps output only after computing complete deterministic counts',()=>{
  const before=catalog([]);
  const after=catalog([row('Zulu','z'),row('Alpha','a'),row('Mike','m')]);
  const r=api().diffCatalog(before,after,{limit:1});
  assert.equal(r.totalChanges,3);
  assert.equal(r.counts.added,3);
  assert.equal(r.truncated,true);
  assert.equal(r.changes.length,1);
  assert.equal(r.changes[0].listingLabel,'Alpha');
});

test('both complete snapshots are validated, and malformed layout or invalid limit refuses the report',()=>{
  const { diffCatalog } = api();
  const good=catalog([row('Alpha','same')]);
  for(const bad of [
    good.replace('### Chat Interfaces','### Unknown'),
    good.replace('Model','Model\u202e'),
    good.replace('Model','<!-- https://fixture.invalid/hidden -->'),
    'x'.repeat(1024*1024+1),
  ]) {
    assert.throws(()=>diffCatalog(bad,good));
    assert.throws(()=>diffCatalog(good,bad));
  }
  for(const limit of [0,101,1.5,'5',NaN]) assert.throws(()=>diffCatalog(good,good,{limit}));
});

test('exact current checked-in catalog self-comparison is clean without visiting any listed service',()=>{
  const text=readFileSync(join(__dirname,'..','README.md'),'utf8');
  const r=api().diffCatalog(text,text);
  assert.ok(r.before.directoryRows>60);
  assert.equal(r.counts.unchanged,r.before.directoryRows);
  assert.equal(r.totalChanges,0);
  assert.equal(r.before.sourceDigestSha256,r.after.sourceDigestSha256);
});

test('actual CLI reads only explicit bounded regular snapshots and writes one deterministic report',t=>{
  const root=mkdtempSync(join(tmpdir(),'no-cost-ai-diff-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const before=join(root,'before.md'), after=join(root,'after.md');
  const a=catalog([row('Alpha','old')]), b=catalog([row('Alpha','new')]);
  writeFileSync(before,a);writeFileSync(after,b);
  const script=join(__dirname,'..','scripts','catalog-diff.cjs');
  const run=args=>spawnSync(process.execPath,[script,...args],{cwd:root,encoding:'utf8',timeout:5000});
  const valid=run(['--before',before,'--after',after,'--limit','5']);
  assert.equal(valid.status,0,valid.stderr);
  assert.deepEqual(JSON.parse(valid.stdout),api().diffCatalog(a,b,{limit:5}));
  assert.doesNotMatch(valid.stdout,/fixture\.invalid|https?:\/\//);
  const invalid=join(root,'synthetic-invalid-sensitive-name.md');
  writeFileSync(invalid,Buffer.from([0xff]));
  const oversized=join(root,'oversized.md');writeFileSync(oversized,'');truncateSync(oversized,1024*1024+1);
  for (const args of [
    ['--before',before],
    ['--before',before,'--before',before,'--after',after],
    ['--before',before,'--after',after,'--limit','0'],
    ['--before',before,'--after',invalid],
    ['--before',before,'--after',oversized],
    ['--before',before,'--after',root],
    ['--before','https://fixture.invalid/remote','--after',after]
  ]) {
    const r=run(args);
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,/No requests made/);
    assert.doesNotMatch(r.stderr,/synthetic-invalid-sensitive-name|fixture\.invalid/);
  }
  if(process.platform!=='win32'){
    const alias=join(root,'alias.md');symlinkSync(before,alias);
    const r=run(['--before',alias,'--after',after]);
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
  }
});
