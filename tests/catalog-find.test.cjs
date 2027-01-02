'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { catalogRows, findCatalog } = require('../scripts/catalog-find.cjs');
const row = (name, models, limits) => '| [' + name + '](https://example.test/' + name + ') | ' + models + ' | ' + limits + ' |';
const header = '| Link | Free Models | Limits |\n| --- | --- | --- |';
const fixture = [
  '## Leaderboards', '| [rank](https://example.test/rank) | Not a provider |',
  '## No Signup Required', '### Chat Interfaces', header,
  row('Alpha', 'Model X', '10 requests'), row('Beta', 'Model Y', ''),
  '| `removed` *(removed: unreachable)* | old | none |',
  '### Voice & Music', header, row('Speaker', 'TTS', 'Short \\| clips'),
  '## Signup Required', '### Chat Interfaces', header,
  row('Alpha', 'Model X', 'Some credits'),
  '### Developer APIs & Platforms', header,
  '| [API](https://example.test/api) | model excerpt [...]',
  '## Contributing', '[docs](https://example.test/docs)',
].join('\n');

test('indexes only provider rows, retains group and topic/source line evidence', () => {
  const rows = catalogRows(fixture);
  assert.deepEqual(rows.map(x => x.listingLabel), ['Alpha','Beta','Speaker','Alpha','API']);
  assert.equal(rows[0].sourceLine, 7);
  assert.equal(rows[0].signupAsListed, 'no-signup-listed');
  assert.equal(rows[3].signupAsListed, 'signup-listed');
  assert.equal(rows[2].category, 'voice');
  assert.equal(rows[2].limitsText, 'Short | clips');
  assert.equal(rows[1].sourceStatus, 'incomplete-directory-row');
  assert.equal(rows[4].limitsText, null);
  assert.equal(rows[4].sourceStatus, 'incomplete-directory-row');
});
test('filters by exact listed signup, category, literal case-insensitive query; never deduplicates cross-group listings', () => {
  assert.equal(findCatalog(fixture, { query: 'MODEL x' }).matchedRows, 2);
  const one = findCatalog(fixture, { signup: 'signup-listed', category:'chat', query:'alpha' });
  assert.equal(one.matchedRows, 1);
  assert.equal(one.rows[0].limitsText, 'Some credits');
  assert.equal(findCatalog(fixture,{query:'.*'}).matchedRows,0);
});
test('counts all matches before cap and identifies incomplete selected rows', () => {
  const report = findCatalog(fixture, { limit: 1 });
  assert.equal(report.matchedRows,5);
  assert.equal(report.incompleteMatches,2);
  assert.equal(report.truncated,true);
  assert.equal(report.rows.length,1);
  assert.equal(findCatalog(fixture,{category:'ide'}).matchedRows,0);
  assert.match(report.caveat,/unverified/);
  assert.match(report.sourceDigestSha256,/^[a-f0-9]{64}$/);
});
test('removes URL destinations and retains reference labels; CRLF same row projection', () => {
  const withRef = fixture.replace('10 requests','10 requests [verify](https://example.test/reference)');
  const report = findCatalog(withRef);
  assert.equal(report.rows[0].limitsText,'10 requests verify');
  assert.doesNotMatch(JSON.stringify(report), /https?:\/\//);
  assert.deepEqual(catalogRows(withRef.replaceAll('\n','\r\n')),catalogRows(withRef));
  assert.notEqual(report.sourceDigestSha256,findCatalog(fixture).sourceDigestSha256);
});
test('bounded input and invalid filter refusal, no interpreting patterns or options', () => {
  for (const filter of [{limit:0},{limit:101},{limit:NaN},{query:'x'.repeat(101)},{category:'unknown'},{signup:'free'}])
    assert.throws(()=>findCatalog(fixture,filter),/Invalid catalog filter/);
  assert.throws(()=>catalogRows('x'.repeat(1024*1024+1)),/limit/);
});
test('refuses hidden layout, control characters, unknown/repeated groups, malformed rows and hidden links', () => {
  for (const input of [
    fixture.replace('### Chat Interfaces','<!--\n### Chat Interfaces\n-->'),
    fixture.replace('### Chat Interfaces','### New Unknown Topic'),
    fixture.replace('### Chat Interfaces','### Chat Interfaces\n### Chat Interfaces'),
    fixture.replace('Model X','Model X\u202e'),
    fixture.replace('Model X','Model X\u001b'),
    fixture.replace('Model X','Model X | unexpected'),
    fixture.replace(header,'| Link | Free Models | Limits |'),
    fixture.replace('## Signup Required','## No Signup Required'),
    fixture.replace('Model X','<!-- https://example.test/hidden -->'),
  ]) assert.throws(()=>catalogRows(input));
});
test('real checked-in directory and actual CLI: no provider selection, no destinations or network', () => {
  const readme = readFileSync(join(__dirname,'..','README.md'),'utf8');
  const real = findCatalog(readme,{category:'api', query:'ollama'});
  assert.ok(real.directoryRows > 60 && real.matchedRows >= 2);
  assert.ok(real.rows.some(x=>x.listingLabel==='ollama.com'));
  assert.doesNotMatch(JSON.stringify(real), /https?:\/\//);
  const script = join(__dirname,'..','scripts','catalog-find.cjs');
  const got = spawnSync(process.execPath,[script,'--category','api','--query','ollama'],{encoding:'utf8',timeout:5000});
  assert.equal(got.status,0,got.stderr);
  assert.deepEqual(JSON.parse(got.stdout),real);
  const bad = spawnSync(process.execPath,[script,'--limit','0'],{encoding:'utf8',timeout:5000});
  assert.equal(bad.status,1);
  assert.equal(bad.stdout,'');
  assert.match(bad.stderr,/No requests made/);
});

function sourcedListing(label, signup, category, checked = '2026-12-29') {
  const readme = readFileSync(join(__dirname,'..','README.md'),'utf8');
  const result = findCatalog(readme,{signup,category,query:label});
  const matches = result.rows.filter(row=>row.listingLabel===label);
  assert.equal(matches.length,1);
  const entry = matches[0];
  assert.equal(entry.sourceStatus,'directory-row-only');
  assert.ok(entry.limitsText.includes(`checked ${checked}`));
  assert.doesNotMatch(JSON.stringify(result),/https?:\/\//);
  assert.match(result.caveat,/unverified/);
  const source = readme.split(/\r?\n/)[entry.sourceLine-1];
  const links = require('../scripts/directory-links.cjs').extractDirectoryLinks(source);
  return {entry,links};
}

test('ChatGPT guest listing distinguishes regional availability from unverified anonymous model and quota', () => {
  const {entry,links} = sourcedListing('chatgpt.com','no-signup-listed','chat');
  assert.match(entry.modelsText,/specific signed-out model not verified/);
  assert.match(entry.limitsText,/Guest chat is offered in supported regions/);
  assert.match(entry.limitsText,/Exact signed-out quota and model are not stated/);
  assert.match(entry.limitsText,/do not assume signed-in Free allowances apply when signed out/);
  assert.doesNotMatch(entry.modelsText + entry.limitsText,/GPT 3\.5|GPT.4 o|5-10 messages|unlimited/i);
  assert.ok(links.includes('https://help.openai.com/en/articles/12677804-what-is-chatgpt-faq'));
});

test('Claude free chat listing identifies variable allowance, not API or coding entitlement', () => {
  const {entry,links} = sourcedListing('claude.ai','signup-listed','chat');
  assert.match(entry.modelsText,/specific free model IDs not verified/);
  assert.match(entry.limitsText,/resets every five hours/);
  assert.match(entry.limitsText,/messages depend on demand and additional restrictions may apply/);
  assert.match(entry.limitsText,/does not establish free API or Claude Code access/);
  assert.ok(links.includes('https://support.claude.com/en/articles/8114491-get-started-with-claude'));
  assert.ok(links.includes('https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan'));
});

test('OpenRouter free API listing identifies unpaid limits and paid endpoint/add-on risks', () => {
  const {entry,links} = sourcedListing('openrouter.ai','signup-listed','api');
  assert.match(entry.modelsText,/:free/);
  assert.match(entry.limitsText,/20 requests\/min and 50 requests\/day allowance without buying credits/);
  assert.match(entry.limitsText,/failed attempts count/);
  assert.match(entry.limitsText,/Higher allowances require credit purchase/);
  assert.match(entry.limitsText,/all reachable endpoints to be free and no paid add-ons/);
  assert.match(entry.limitsText,/paid fallbacks\/add-ons can incur charges/);
  assert.match(entry.limitsText,/Other \$0 listings may require a funded account/);
  assert.ok(links.includes('https://openrouter.ai/collections/free-models/'));
  assert.ok(links.includes('https://www.openrouter.ai/docs/guides/routing/model-variants/free'));
});

test('Groq listing distinguishes actual API model quotas from unverified web chat', () => {
  const {entry,links} = sourcedListing('console.groq.com','signup-listed','api','2026-12-31');
  assert.match(entry.limitsText,/Model-specific request, token and audio quotas/);
  assert.match(entry.limitsText,/Developer plan is billed/);
  assert.ok(links.includes('https://console.groq.com/docs/rate-limits'));
  const rows = findCatalog(readFileSync(join(__dirname,'..','README.md'),'utf8'),{signup:'signup-listed',category:'chat',query:'groq.com'}).rows;
  assert.equal(rows.length,1);
  assert.match(rows[0].modelsText,/free web-chat access not verified/);
  assert.doesNotMatch(rows[0].limitsText,/30 requests|40 000 tokens/);
});

test('Gemini API listing distinguishes regional terms, privacy and variable model/project limits', () => {
  const {entry,links} = sourcedListing('ai.google.dev','signup-listed','api','2026-12-31');
  assert.match(entry.limitsText,/model-dependent project quotas/);
  assert.match(entry.limitsText,/midnight Pacific/);
  assert.match(entry.limitsText,/different data terms for the UK, EEA and Switzerland/);
  assert.match(entry.limitsText,/Paid Services are required when offering API clients/);
  assert.ok(links.includes('https://aistudio.google.com/docs/terms'));
});

test('OpenAI API listing never conflates ChatGPT subscription and API allowance', () => {
  const {entry,links} = sourcedListing('platform.openai.com','signup-listed','api','2026-12-31');
  assert.match(entry.modelsText,/No general free API allowance verified/);
  assert.match(entry.limitsText,/API billing are separate/);
  assert.match(entry.limitsText,/Qualifying Pro and Business subscriptions may grant promotional API credits/);
  assert.match(entry.limitsText,/Plus is excluded from this offer/);
  assert.ok(links.includes('https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform'));
});

test('Workers AI listing distinguishes free compute allowance from paid-only access and overage', () => {
  const {entry,links} = sourcedListing('developers.cloudflare.com','signup-listed','api','2026-12-31');
  assert.match(entry.limitsText,/10,000 Neurons\/day/);
  assert.match(entry.limitsText,/compute units, not requests or tokens/);
  assert.match(entry.limitsText,/Some models require paid billing/);
  assert.match(entry.limitsText,/Workers Paid charges for overage/);
  assert.ok(links.includes('https://developers.cloudflare.com/workers-ai/platform/pricing/'));
});

test('dated source filter is optional, complete, exact and evidence-only',()=>{
  const marker = (date) => '10 requests [terms](https://example.test/terms) (checked '+date+').';
  let raw = fixture.replace('10 requests', marker('2026-12-31'))
    .replace('Some credits', marker('2026-12-29'))
    .replace('Short \\| clips', marker('2026-02-29'));
  const report = findCatalog(raw, {checkedSince:'2026-12-30'});
  assert.equal(report.matchedRows,1);
  assert.equal(report.datedMatches,1);
  assert.equal(report.checkedSince,'2026-12-30');
  assert.equal(report.rows[0].sourceCheckedDate,'2026-12-31');
  assert.equal(report.rows[0].signupAsListed,'no-signup-listed');
  assert.match(report.caveat,/unverified/);
  assert.doesNotMatch(JSON.stringify(report),/https?:\/\//);
  const all=findCatalog(raw,{limit:1});
  assert.equal(all.matchedRows,5);
  assert.equal(all.datedMatches,2);
  assert.equal(all.rows.length,1);
  assert.equal(all.checkedSince,null);
  assert.equal(findCatalog(raw,{checkedSince:'2027-01-01'}).matchedRows,0);
  for (const bad of ['2026-02-29','2026-04-31','2026-1-01','2026-12-31\n',null]) {
    assert.throws(()=>findCatalog(raw,{checkedSince:bad}),/Invalid catalog filter/);
  }
  for (const limits of [
    '10 requests (checked 2026-12-31).',
    '[terms](https://example.test/terms) (checked 2026-12-31) (checked 2026-12-30).',
    '[terms](https://example.test/terms) (checked 2026-12-31) trailing data',
    '[terms](https://example.test/terms) [...] (checked 2026-12-31).'
  ]) {
    raw=fixture.replace('10 requests', limits);
    assert.equal(findCatalog(raw,{checkedSince:'2026-12-01'}).matchedRows,0);
    assert.equal(findCatalog(raw).rows[0].sourceCheckedDate,null);
  }
});

test('dated CLI filters current directory without claiming free access',()=>{
  const readme=readFileSync(join(__dirname,'..','README.md'),'utf8');
  const options={category:'api',checkedSince:'2026-12-31'};
  const expected=findCatalog(readme, options);
  assert.ok(expected.rows.some(row=>row.listingLabel==='www.together.ai'));
  assert.ok(expected.rows.every(row=>row.sourceCheckedDate>='2026-12-31'));
  const got=spawnSync(process.execPath,[join(__dirname,'..','scripts','catalog-find.cjs'),'--category','api','--checked-since','2026-12-31'],{encoding:'utf8',timeout:5000});
  assert.equal(got.status,0,got.stderr);
  assert.deepEqual(JSON.parse(got.stdout),expected);
});

test('Together and Hugging Face distinguish zero rates or downloadable models from funded hosted access',()=>{
  const {entry: together}=sourcedListing('www.together.ai','signup-listed','api','2026-12-31');
  assert.match(together.modelsText,/Prism-ML\/Ternary-Bonsai-27B/);
  assert.match(together.limitsText,/purchase at least \$15/);
  assert.match(together.limitsText,/no signup credits/);
  assert.match(together.limitsText,/auto-recharge is not a spending cap/);
  const {entry: hf}=sourcedListing('huggingface.co','signup-listed','api','2026-12-31');
  assert.match(hf.limitsText,/Free accounts now have no included monthly Inference Providers credits/);
  assert.match(hf.limitsText,/requires credit purchase or a paid subscription/);
  assert.match(hf.limitsText,/local execution has hardware and electricity costs/);
});

test('Gemini web distinguishes anonymous features from personal-account compute allowance',()=>{
  const guest=sourcedListing('gemini.google.com','no-signup-listed','chat','2026-12-31');
  const account=sourcedListing('gemini.google.com','signup-listed','chat','2026-12-31');
  assert.match(guest.entry.limitsText,/location and device/);
  assert.match(guest.entry.limitsText,/signed-out model and quota not verified/);
  assert.match(account.entry.limitsText,/five-hour refreshes until the weekly limit/);
  assert.match(account.entry.limitsText,/not an API quota/);
  assert.ok(account.links.includes('https://support.google.com/gemini/answer/16275805?hl=en-GB'));
});

test('Mistral Vibe uses documented account allowance, not an assumed free API or guest quota',()=>{
  const {entry,links}=sourcedListing('chat.mistral.ai','signup-listed','chat','2026-12-31');
  assert.match(entry.modelsText,/Vibe.*formerly Le Chat/);
  assert.match(entry.limitsText,/guest access and anonymous quota unverified/);
  assert.match(entry.limitsText,/API usage is separately billed/);
  assert.ok(links.includes('https://docs.mistral.ai/admin/billing-usage'));
  assert.equal(findCatalog(readFileSync(join(__dirname,'..','README.md'),'utf8'),{signup:'no-signup-listed',query:'chat.mistral.ai'}).matchedRows,0);
});

test('Perplexity distinguishes free account search from paid API and unverified guest allowances',()=>{
  const {entry,links}=sourcedListing('perplexity.ai','signup-listed','chat','2026-12-31');
  assert.match(entry.limitsText,/3 Pro Searches per day/);
  assert.match(entry.limitsText,/guest quota unverified/);
  assert.match(entry.limitsText,/API is separately pay-as-you-go/);
  assert.ok(links.includes('https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you'));
});

test('IDE discovery distinguishes Rovo Dev paid-site credit allowance from open beta access',()=>{
  const {entry,links}=sourcedListing('Rovo Dev Agents','signup-listed','ide','2027-01-01');
  assert.match(entry.limitsText,/paid Jira/);
  assert.match(entry.limitsText,/350 Rovo Dev credits per member each month/);
  assert.match(entry.limitsText,/stops until the next cycle/);
  assert.match(entry.limitsText,/retirement.*date.*not announced/);
  assert.ok(links.includes('https://www.atlassian.com/licensing/rovo-dev'));
  assert.ok(links.includes('https://support.atlassian.com/subscriptions-and-billing/docs/how-billing-works-for-rovo-dev-standard/'));
});

test('Kiro Free has a shared work allowance, not paid trial credits or a third-party API budget',()=>{
  const {entry,links}=sourcedListing('kiro.dev','signup-listed','ide','2027-01-01');
  assert.match(entry.modelsText,/Sonnet 4\.5.*Haiku 4\.5/);
  assert.match(entry.limitsText,/50 credits a month/);
  assert.match(entry.limitsText,/not 50 prompts/);
  assert.match(entry.limitsText,/Kiro Web requires a paid plan/);
  assert.match(entry.limitsText,/Official ACP-compatible IDEs are supported/);
  assert.match(entry.limitsText,/Add-on purchases are unavailable on Free/);
  assert.match(entry.limitsText,/not permitted/);
  assert.ok(links.includes('https://kiro.dev/pricing/'));
  assert.ok(links.includes('https://kiro.dev/docs/billing/add-on-credits/'));
});

test('maintenance queue includes missing or older source evidence, not the boundary date',()=>{
  const listed = date => 'A limit [source](https://example.test/terms) (checked '+date+').';
  const raw = fixture.replace('10 requests',listed('2026-12-30'))
    .replace('Some credits',listed('2026-12-31'));
  const queue = findCatalog(raw,{reviewBefore:'2026-12-31',limit:1});
  assert.equal(queue.reviewBefore,'2026-12-31');
  assert.equal(queue.matchedRows,4); assert.equal(queue.datedMatches,1);
  assert.equal(queue.incompleteMatches,2); assert.equal(queue.rows.length,1);
  assert.equal(queue.rows[0].sourceCheckedDate,'2026-12-30');
  assert.ok(queue.truncated);
  assert.throws(()=>findCatalog(raw,{reviewBefore:'2026-02-30'}),/Invalid catalog filter/);
  assert.throws(()=>findCatalog(raw,{reviewBefore:'2026-12-31',checkedSince:'2026-01-01'}),/Invalid catalog filter/);
  assert.ok(!Object.hasOwn(findCatalog(raw),'reviewBefore'));
});
test('CLI outputs the local review backlog and refuses conflicting date filters',()=>{
  const script=join(__dirname,'..','scripts','catalog-find.cjs');
  const args=['--category','api','--review-before','2026-12-31'];
  const got=spawnSync(process.execPath,[script,...args],{encoding:'utf8',timeout:5000});
  assert.equal(got.status,0,got.stderr);
  const report=JSON.parse(got.stdout);
  assert.ok(report.rows.length>0); assert.ok(report.rows.every(row=>row.sourceCheckedDate===null || row.sourceCheckedDate<'2026-12-31'));
  assert.doesNotMatch(got.stdout,/https?:\/\//);
  const bad=spawnSync(process.execPath,[script,...args,'--checked-since','2026-01-01'],{encoding:'utf8',timeout:5000});
  assert.equal(bad.status,1); assert.equal(bad.stdout,'');
});
test('maintenance pages cover an unchanged snapshot without duplicates or omitted rows',()=>{
  const filters={reviewBefore:'2026-12-31',limit:2};
  const first=findCatalog(fixture,filters);
  assert.equal(first.offset,0); assert.equal(first.nextOffset,2);
  const next=findCatalog(fixture,{...filters,offset:first.nextOffset,expectedDigest:first.sourceDigestSha256});
  const last=findCatalog(fixture,{...filters,offset:next.nextOffset,expectedDigest:first.sourceDigestSha256});
  assert.deepEqual([...first.rows,...next.rows,...last.rows],findCatalog(fixture,{reviewBefore:'2026-12-31'}).rows);
  assert.equal(last.nextOffset,null); assert.equal(last.truncated,false);
  assert.equal(next.matchedRows,first.matchedRows);
  assert.equal(next.incompleteMatches,first.incompleteMatches);
  assert.throws(()=>findCatalog(fixture+'\n',{...filters,offset:2,expectedDigest:first.sourceDigestSha256}),/snapshot changed/);
  for(const args of [{offset:2},{offset:-1},{offset:1.5},{offset:1048577},{expectedDigest:'wrong'}])
    assert.throws(()=>findCatalog(fixture,args),/Invalid catalog filter/);
});
test('CLI resumes only a pinned local snapshot and refuses ambiguous options',()=>{
  const script=join(__dirname,'..','scripts','catalog-find.cjs');
  const run=args=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',timeout:5000});
  const args=['--review-before','2026-12-31','--limit','2'];
  const first=JSON.parse(run(args).stdout);
  const second=run([...args,'--offset','2','--expect-digest',first.sourceDigestSha256]);
  assert.equal(second.status,0,second.stderr);
  assert.equal(JSON.parse(second.stdout).offset,2);
  assert.equal(JSON.parse(second.stdout).rows.length,2);
  assert.notEqual(JSON.parse(second.stdout).rows[0].sourceLine,first.rows[0].sourceLine);
  for(const bad of [['--offset','2'],['--offset','+2'],['--offset','02'],['--expect-digest','0'.repeat(64)],['--limit','3'],['--help']]){
    const refused=run([...args,...bad]); assert.equal(refused.status,1); assert.equal(refused.stdout,'');
  }
});
test('Fireworks training and limited pass coverage are not a general free inference entitlement',()=>{
  const {entry,links}=sourcedListing('fireworks.ai','signup-listed','api','2027-01-01');
  assert.match(entry.modelsText,/GLM 5\.3 Flash.*Inkling 2 Small/);
  assert.match(entry.limitsText,/one active run per model per account/);
  assert.match(entry.limitsText,/prepaid credits/);
  assert.match(entry.limitsText,/closed to new subscriptions/);
  assert.match(entry.limitsText,/Nexus CLI.*Codex.*ChatGPT desktop.*do not fall back/i);
  assert.ok(links.includes('https://fireworks.ai/pricing'));
  assert.ok(links.includes('https://docs.fireworks.ai/firepass'));
});

test('an interrupted or truncated catalog header is not valid evidence of an empty table', () => {
  const title = '| Link | Free Models | Limits |';
  const prefix = ['## No Signup Required', '## Signup Required', '### Chat Interfaces', title].join('\n');
  for (const tail of ['', '\n', '\n## Contributing', '\n### Voice & Music', '\nnotes', '\n' + title + '\n| --- | --- | --- |'])
    assert.throws(() => findCatalog(prefix + tail), /Missing directory table separator/);
  assert.equal(findCatalog(prefix + '\n| --- | --- | --- |').directoryRows, 0);
});

test('ElevenCreative free voice listing separates credit units and publishing rights from live agent access', () => {
  const {entry, links} = sourcedListing('elevenlabs.io','signup-listed','voice','2027-01-02');
  assert.equal(entry.sourceCheckedDate,'2027-01-02');
  assert.match(entry.modelsText,/specific free models not verified/);
  assert.match(entry.limitsText,/10,000 credits per month, not a guaranteed character count/);
  assert.match(entry.limitsText,/cannot be used commercially/);
  assert.match(entry.limitsText,/requires title attribution/);
  assert.match(entry.limitsText,/not a verified allowance for live agent calls/);
  assert.ok(links.includes('https://elevenlabs.io/pricing'));
  assert.ok(links.includes('https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform'));
});

test('Replicate is discoverable as a limited trial, not recurring free API capacity', () => {
  const {entry, links} = sourcedListing('replicate.com','signup-listed','api','2027-01-02');
  assert.match(entry.modelsText,/Try for Free collection/);
  assert.match(entry.limitsText,/after the trial limit requires billing and purchased credit/);
  assert.match(entry.limitsText,/no recurring free API quota is documented/);
  assert.match(entry.limitsText,/not a hard spending cap/);
  assert.ok(links.includes('https://replicate.com/collections/try-for-free'));
  assert.ok(links.includes('https://replicate.com/docs/topics/billing/prepaid-credit'));
});
