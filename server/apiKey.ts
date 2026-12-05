/**
 * Clean up common copy-paste mistakes in a Garmin Personal API key: spaces or line breaks,
 * surrounding quotes, or a pasted "GARMIN_PERSONAL_API_KEY=" or "ApiKey " prefix.
 */
export function normalizeKey(raw: string): string {
  let key = raw.replace(/\s+/g, '');
  key = key.replace(/^GARMIN_PERSONAL_API_KEY=/i, '');
  key = key.replace(/^ApiKey(?=GCDC_)/i, '');
  key = key.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
  return key;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Describe a key's format without revealing it, to spot a wrong or incomplete paste.
 * Keys created in Garmin Connect look like GCDC_<id>.<id>.<secret>.<number>.
 */
export function describeKey(key: string) {
  const parts = key.split('.');
  const first = parts[0]?.replace(/^GCDC_/, '') ?? '';
  const checks = {
    length: key.length,
    startsWithGCDC: key.startsWith('GCDC_'),
    parts: parts.length,
    firstPartIsId: UUID.test(first),
    secondPartIsId: UUID.test(parts[1] ?? ''),
    lastPartIsNumber: /^\d+$/.test(parts[parts.length - 1] ?? ''),
  };
  const looksRight =
    checks.startsWithGCDC && checks.parts === 4 && checks.firstPartIsId && checks.secondPartIsId && checks.lastPartIsNumber;
  return { ...checks, looksRight };
}

/** Remove anything key-like or ID-like from text before showing it. */
export function redact(text: string): string {
  return text
    .replace(/GCDC_[^\s"',]+/g, '<key>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>');
}
