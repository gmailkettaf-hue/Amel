import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

export function crossModuleInternalImport(fromFile: string, specifier: string, modulesRoot: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const target = resolve(dirname(fromFile), specifier);
  const relativeTarget = relative(modulesRoot, target);
  if (relativeTarget.startsWith("..") || isAbsolute(relativeTarget)) return null;
  const parts = relativeTarget.split(sep).filter(Boolean);
  if (parts.length === 0) return null;
  const fromRelative = relative(modulesRoot, fromFile);
  const fromModule = fromRelative.split(sep)[0];
  const targetModule = parts[0];
  if (!fromModule || targetModule === fromModule) return null;
  const publicEntry = parts.length === 1 || (parts.length === 2 && /^index(?:\\.(?:ts|tsx|js|mjs))?$/.test(parts[1] ?? ""));
  return publicEntry ? null : targetModule;
}
