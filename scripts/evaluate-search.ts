import { searchWeb, type ProviderStatus, type WebSearchResult } from '../src/lib/privacy/web-search';

const cases = [
  ['JavaScript programming language', ['javascript', 'programming']],
  ['Python tutorial for beginners', ['python', 'tutorial']],
  ['React documentation hooks', ['react', 'hooks']],
  ['REST API security best practices', ['rest', 'security']],
  ['Linux command line guide', ['linux', 'command']],
  ['how to use Git branches', ['git', 'branch']],
  ['machine learning explained', ['machine', 'learning']],
  ['climate change causes and effects', ['climate', 'change']],
  ['photosynthesis process in plants', ['photosynthesis', 'plant']],
  ['quantum mechanics basics', ['quantum', 'mechanics']],
  ['human genome project', ['genome', 'human']],
  ['James Webb Space Telescope images', ['james', 'webb']],
  ['Newton laws of motion', ['newton', 'motion']],
  ['calculus derivative rules', ['calculus', 'derivative']],
  ['free online algebra course', ['algebra', 'course']],
  ['university scholarship application', ['scholarship', 'university']],
  ['World War II timeline', ['world', 'war']],
  ['French to English dictionary', ['french', 'english']],
  ['healthy Mediterranean diet recipes', ['mediterranean', 'diet']],
  ['weather forecast meaning of humidity', ['humidity', 'weather']],
  ['how to change a bicycle tire', ['bicycle', 'tire']],
  ['home energy saving tips', ['energy', 'home']],
  ['NASA Artemis mission news', ['artemis', 'nasa']],
  ['2026 World Cup schedule', ['world', 'cup']],
  ['United Nations climate report', ['united', 'nations']],
  ['New York Times technology news', ['technology', 'news']],
  ['secure password manager comparison', ['password', 'manager']],
  ['best way to remove coffee stains', ['coffee', 'stain']],
  ['US passport renewal process', ['passport', 'renewal']],
  ['Tokyo public transportation guide', ['tokyo', 'transportation']],
  ['javscript', ['javascript']],
  ['What is the difference between weather and climate', ['weather', 'climate']],
  ['python', ['python']],
  ['explain how renewable energy systems reduce household electricity costs over time', ['renewable', 'energy']],
] as const;

function relevant(result: WebSearchResult, terms: readonly string[]) {
  const text = `${result.title} ${result.description}`.toLowerCase();
  return terms.every((term) => text.includes(term));
}

async function checkLink(url: string): Promise<number | null> {
  try {
    let response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'MiniTorSearchEvaluation/1.0' } });
    if (response.status === 405 || response.status === 403) response = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(3500), headers: { Range: 'bytes=0-0', 'User-Agent': 'MiniTorSearchEvaluation/1.0' } });
    return response.status;
  } catch { return null; }
}

const output: Array<{ query: string; ms: number; top: WebSearchResult | null; results: WebSearchResult[]; providers: ProviderStatus[]; relevant: (result: WebSearchResult) => boolean }> = [];
let next = 0;
async function worker() {
  while (true) {
    const index = next++;
    if (index >= cases.length) return;
    const [query, terms] = cases[index]!;
    const start = Date.now();
    const response = await searchWeb(query, 'all');
    output[index] = { query, ms: Date.now() - start, top: response.results[0] ?? null, results: response.results, providers: response.providers, relevant: (item) => relevant(item, terms) };
    console.log(`${index + 1}/${cases.length} ${query}: ${response.results.length} results (${Date.now() - start}ms)`);
  }
}

await Promise.all([worker(), worker(), worker()]);

const top5 = output.flatMap((item) => item.results.slice(0, 5).map((result) => item.relevant(result)));
const top10 = output.flatMap((item) => item.results.slice(0, 10).map((result) => item.relevant(result)));
const duplicateCounts = output.map((item) => {
  const keys = item.results.map((result) => result.url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase());
  return keys.length - new Set(keys).size;
});
const resultCount = output.reduce((sum, item) => sum + item.results.length, 0);
const links = output.flatMap((item) => item.top ? [item.top.url] : []);
const linkResults = await Promise.all(links.map(checkLink));
const forcedFallback = await searchWeb('secure password manager', 'marginalia');
const incidentalNoise = await searchWeb('crazyyyy', 'all');
const avgMs = Math.round(output.reduce((sum, item) => sum + item.ms, 0) / output.length);

console.log('\nRepresentative top results:');
for (const query of ['JavaScript programming language', 'NASA Artemis mission news', 'Tokyo public transportation guide']) {
  const results = output.find((item) => item.query === query)?.results.slice(0, 5) ?? [];
  console.log(`- ${query}:`);
  for (const result of results) console.log(`  ${result.title} — ${result.source} — ${result.url}`);
}
console.log('\nLive search evaluation');
console.log(JSON.stringify({
  queries: output.length,
  topResultCoverage: output.filter((item) => item.top && item.relevant(item.top)).length / output.length,
  precisionAt5: top5.filter(Boolean).length / Math.max(1, top5.length),
  precisionAt10: top10.filter(Boolean).length / Math.max(1, top10.length),
  duplicateResultRate: duplicateCounts.reduce((sum, count) => sum + count, 0) / Math.max(1, resultCount),
  sampledTopLinkBrokenRate: linkResults.filter((status) => status === 404 || status === 410).length / Math.max(1, linkResults.length),
  sampledTopLinkUnverifiedRate: linkResults.filter((status) => status === null || status === 403 || status === 429 || (status !== null && status >= 500)).length / Math.max(1, linkResults.length),
  sampledTopLinks: linkResults.length,
  averageLatencyMs: avgMs,
  providerFallback: { count: forcedFallback.results.length, sources: forcedFallback.providers.map((item) => `${item.provider}:${item.ok ? item.count : 'failed'}`) },
  incidentalOneWordQueryResults: incidentalNoise.results.length,
  providerFailuresAcrossQueries: output.reduce((n, item) => n + item.providers.filter((item) => !item.ok).length, 0),
}, null, 2));

for (const item of output) {
  if (item.top && !item.relevant(item.top)) console.log(`Top result misses expected concepts: ${item.query} → ${item.top.title}`);
  if (item.results.length > 0 && !item.results.slice(0, 5).some(item.relevant)) console.log(`No expected concept in top 5: ${item.query}`);
}
