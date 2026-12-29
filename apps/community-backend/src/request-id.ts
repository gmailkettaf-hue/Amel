const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

export function normalizeRequestId(supplied?: string): string {
  const value = supplied?.trim() ?? "";
  return REQUEST_ID_PATTERN.test(value) ? value : crypto.randomUUID();
}
