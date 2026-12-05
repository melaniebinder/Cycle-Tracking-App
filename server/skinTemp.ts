/**
 * Find the nightly skin temperature deviation (°C) in a Garmin sleep response.
 *
 * Garmin doesn't document the field name in a public schema, so we search for it: a numeric field whose
 * name mentions skin temperature and a deviation/change, preferring an average in Celsius near
 * the top of the response over per-minute readings in lists, and skipping Fahrenheit fields.
 */
export function findSkinTempDeviation(sleep: unknown): { path: string; value: number } | null {
  let best: { score: number; path: string; value: number } | null = null;
  for (const { path, value } of numericLeaves(sleep)) {
    const leaf = path.split('.').pop()!.replace(/\[\d+\]/g, '');
    const lower = leaf.toLowerCase();
    if (!/skin.?temp/.test(lower)) continue;
    if (!lower.includes('deviation') && !lower.includes('change')) continue;
    if (lower.endsWith('f') || lower.includes('fahrenheit')) continue;
    const inList = path.includes('[');
    const score =
      (/avg|average/.test(lower) ? 4 : 0) +
      (lower.endsWith('c') || lower.includes('celsius') ? 2 : 0) -
      (inList ? 8 : 0) -
      (path.split('.').length - 1);
    if (!best || score > best.score) best = { score, path, value };
  }
  // A deviation is small; anything larger is an absolute temperature we don't want.
  if (!best || Math.abs(best.value) > 5) return null;
  return { path: best.path, value: Math.round(best.value * 100) / 100 };
}

function* numericLeaves(node: unknown, path = ''): Generator<{ path: string; value: number }> {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) yield* numericLeaves(node[i], `${path}[${i}]`);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) yield* numericLeaves(v, path ? `${path}.${k}` : k);
  } else if (typeof node === 'number' && Number.isFinite(node)) {
    yield { path, value: node };
  }
}

/**
 * Describe the shape of a JSON value (field names and types, no values), so a response can be
 * shared to map new fields without sharing any health data.
 */
export function describeShape(node: unknown, depth = 0): unknown {
  if (Array.isArray(node)) return node.length ? [describeShape(node[0], depth + 1), `…${node.length} items`] : [];
  if (node && typeof node === 'object') {
    if (depth > 6) return '{…}';
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, describeShape(v, depth + 1)]));
  }
  return node === null ? 'null' : typeof node;
}
