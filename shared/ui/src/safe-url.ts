/** Returns an HTTP(S) URL, optionally resolving relative paths against a trusted base. */
export function safeHttpUrl(value: string | null | undefined, base?: string | URL): string | undefined {
  if (!value) return undefined;
  try {
    const url = base === undefined ? new URL(value) : new URL(value, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
