type LogContext = Record<string, unknown>;
const SENSITIVE_KEY = /password|token|authorization|secret|phone|email|credential|cookie/i;

export function redact(context: LogContext): LogContext {
  return Object.fromEntries(Object.entries(context).map(([key, value]) => [
    key,
    SENSITIVE_KEY.test(key) ? "[REDACTED]" : value,
  ]));
}

function write(level: "info" | "warn" | "error", message: string, context: LogContext): void {
  const record = JSON.stringify({ level, message, ...redact(context) });
  if (level === "error") console.error(record);
  else if (level === "warn") console.warn(record);
  else console.log(record);
}

export const logger = {
  info: (message: string, context: LogContext = {}) => write("info", message, context),
  warn: (message: string, context: LogContext = {}) => write("warn", message, context),
  error: (message: string, context: LogContext = {}) => write("error", message, context),
};
