function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Accepts absolute HTTP(S) URLs without embedded credentials; rejects script and data URLs. */
export function safeHttpUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== "string" || !value || value.includes("\\") || hasControlCharacters(value)) return undefined;
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

/**
 * Accepts an absolute HTTP(S) media URL or a safe root-relative application path.
 * Relative paths remain relative so each app can serve its own same-origin media.
 */
export function safeMediaUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== "string" || !value) return undefined;

  const absoluteUrl = safeHttpUrl(value);
  if (absoluteUrl) return absoluteUrl;

  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    hasControlCharacters(value)
  ) {
    return undefined;
  }

  const path = value.split(/[?#]/, 1)[0] ?? "";
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return undefined;
  }

  // Reject nested percent-encoding so a downstream decoder cannot reveal traversal.
  if (
    decodedPath.includes("\\") ||
    hasControlCharacters(decodedPath) ||
    /%[0-9a-f]{2}/i.test(decodedPath) ||
    decodedPath.split("/").some(segment => segment === "." || segment === "..")
  ) {
    return undefined;
  }

  return value;
}
