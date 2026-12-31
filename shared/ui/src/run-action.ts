import { isStaleSessionRequest } from "./session";

export type RunActionOptions<T> = {
  fallbackError: string;
  setBusy?: (busy: boolean) => void;
  setError?: (message: string) => void;
  shouldUpdate?: () => boolean;
  onSuccess?: (result: T) => void | Promise<void>;
};

/** Runs a mutation with consistent busy/error handling and stale-screen protection. */
export async function runAction<T>(action: () => Promise<T>, options: RunActionOptions<T>): Promise<T | undefined> {
  const shouldUpdate = () => options.shouldUpdate?.() ?? true;
  if (shouldUpdate()) {
    options.setBusy?.(true);
    options.setError?.("");
  }
  try {
    const result = await action();
    if (shouldUpdate()) await options.onSuccess?.(result);
    return result;
  } catch (error) {
    if (shouldUpdate() && !isStaleSessionRequest(error)) {
      if (options.setError) {
        options.setError(error instanceof Error ? error.message : options.fallbackError);
      } else {
        // Never silently consume a failed mutation when the caller has no UI error channel.
        console.error("AMAL action failed:", error instanceof Error ? error.name : "UnknownError");
      }
    }
    return undefined;
  } finally {
    if (shouldUpdate()) options.setBusy?.(false);
  }
}
