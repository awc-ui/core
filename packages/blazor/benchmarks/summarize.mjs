import { readFile } from 'node:fs/promises';

const csv = process.argv[2] === '--csv';
const inputs = process.argv.slice(csv ? 3 : 2);
if (inputs.length === 0) throw new Error('Pass one or more samples.jsonl files');
const records = (await Promise.all(inputs.map(file => readFile(file, 'utf8'))))
  .flatMap(text => text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line)));
const rows = Object.groupBy(records, item =>
  [item.provider, item.variant, item.kind, item.count, item.size, item.cache].join('/'));
function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return Math.round(sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] * 100) / 100;
}
function distribution(values) {
  const measured = values.filter(Number.isFinite);
  return { n: measured.length, p50: percentile(measured, 0.5), p95: percentile(measured, 0.95) };
}
const measures = {
  htmlBytes: sample => sample.html.rawBytes,
  htmlGzip6Bytes: sample => sample.html.gzip6Bytes,
  dsdTemplates: sample => sample.html.declarativeShadows,
  serverHeadersMs: sample => Number(sample.serverTiming?.match(/response;dur=([\d.]+)/)?.[1]),
  firstVisibleMs: sample => sample.marks.visible,
  allCoreReadyMs: sample => sample.marks.coreReady,
  blazorReadyMs: sample => sample.marks.blazorReady,
  firstControlReadyMs: sample => sample.marks.firstControlReady,
  readyForInteractionMs: sample => sample.marks.interactive,
  firstSuccessfulInteractionMs: sample => sample.marks.commit,
  actionToCommitMs: sample => sample.interaction.actionToCommitMs,
  editToCommitMs: sample => sample.interaction.editToCommitMs,
  editToNextFrameMs: sample => sample.interaction.editToNextFrameMs,
  dotnetNetworkBytes: sample => sample.assetTotals.dotnetRuntime?.networkBytes ?? 0,
  coreCodeTransferBytes: sample => sample.coreCode?.transferBytes,
  coreCodeEncodedBodyBytes: sample => sample.coreCode?.encodedBodyBytes,
  coreCodeDecodedBodyBytes: sample => sample.coreCode?.decodedBodyBytes,
  wrapperNetworkBytes: sample => sample.assetTotals.wrapper?.networkBytes ?? 0,
  nativeAdapterNetworkBytes: sample => sample.assetTotals.nativeAdapter?.networkBytes ?? 0,
  startupSocketPayloadBytes: sample => sample.sockets.startup.sentBytes + sample.sockets.startup.receivedBytes,
  editSocketPayloadBytes: sample => sample.sockets.interaction.sentBytes + sample.sockets.interaction.receivedBytes,
  editSocketFrames: sample => sample.sockets.interaction.sent + sample.sockets.interaction.received,
  jsHeapAfterGcBytes: sample => sample.heap.usedBytes,
  domNodesAfterGc: sample => sample.heap.domNodes,
  ssrSampledPeakWaitingDepth: sample => sample.provider === 'node' && sample.ssr.queueSamples > 0
    ? sample.ssr.queuePeak : undefined,
};
const summary = Object.fromEntries(Object.entries(rows).map(([key, samples]) => {
  const passed = samples.filter(sample => sample.result === 'ok');
  const renders = passed.flatMap(sample => sample.ssr.samples);
  return [key, {
    successful: passed.length, attempted: samples.length,
    failures: samples.filter(sample => sample.result !== 'ok').map(sample => ({ repetition: sample.repetition, error: sample.error })),
    metrics: Object.fromEntries(Object.entries(measures).map(([name, read]) => [name, distribution(passed.map(read))])),
    ssr: { queueResidenceMs: distribution(passed.flatMap(sample => sample.ssr.queueWaitMs ?? [])),
      workerExchangeMs: distribution(passed.flatMap(sample => sample.ssr.workerExchangeMs ?? [])),
      outcomes: Object.fromEntries(Object.entries(Object.groupBy(renders, render => render.outcome))
      .map(([outcome, entries]) => [outcome, entries.length])),
    successfulRenderIncludingQueueMs: distribution(renders.filter(render => render.outcome === 'Host').map(render => render.durationMs)) },
  }];
}));
if (csv) {
  const header = ['provider', 'variant', 'kind', 'controls', 'options_per_select', 'cache',
    'pages_attempted', 'pages_successful', 'metric', 'sample_count', 'p50', 'p95'];
  process.stdout.write(header.join(',') + '\n');
  for (const [key, row] of Object.entries(summary)) {
    const identity = [...key.split('/'), row.attempted, row.successful];
    const metrics = {
      ...row.metrics, queueResidenceMs: row.ssr.queueResidenceMs, workerExchangeMs: row.ssr.workerExchangeMs,
      successfulRenderIncludingQueueMs: row.ssr.successfulRenderIncludingQueueMs,
    };
    for (const [outcome, count] of Object.entries(row.ssr.outcomes)) {
      metrics['providerOutcomes.' + outcome] = { n: count, p50: null, p95: null };
    }
    for (const [name, value] of Object.entries(metrics)) {
      process.stdout.write([...identity, name, value.n, value.p50, value.p95].join(',') + '\n');
    }
  }
} else {
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}
