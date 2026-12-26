import "server-only";

/**
 * Structured JSON logger with redaction (API_DESIGN §104, SYSTEM_DESIGN §62).
 *
 * Never log: passwords, session/reset/member-invitation/guest-invitation/gallery
 * tokens, cookies, or signed storage URLs. Everything passed to the logger is run
 * through `redact()` first, but callers should still avoid passing secrets at all.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;
export type LogRecord = { level: LogLevel; time: string; msg: string } & LogContext;
export type LogSink = (level: LogLevel, line: string) => void;

export const REDACTED = "[REDACTED]";

/** Keys whose values are always secret, whatever they contain. */
const SENSITIVE_KEY =
  /pass(word|wd)?|secret|token|cookie|authorization|signature|pepper|api[-_]?key|credential|session|^otp$/i;

/** Signed storage URLs: S3-style presigned queries and Cloudinary `/s--abcd1234--/` paths. */
const SIGNED_URL = /x-amz-(signature|credential|security-token)=|[?&]signature=|\/s--[\w-]{8}--\//i;

/** Path segments that carry a secret token: `/invite/<token>`, `/join/<token>`, `/api/public/galleries/<token>/…`. */
const TOKEN_PATH =
  /(\/(?:invite|join|gallery|reset-password|member-invitations|api\/public\/invitations|api\/public\/galleries|api\/public\/member-invitations|api\/member-invitations)\/)[^/?#\s"']+/gi;

/** `?token=…`, `&resetToken=…` and similar query parameters. */
const TOKEN_QUERY = /([?&][\w-]*(?:token|secret|signature|key|credential)[\w-]*=)[^&#\s"']+/gi;

/** `Bearer abc…` credentials embedded in strings. */
const BEARER = /\b(bearer)\s+[\w.~+/=-]+/gi;

const MAX_DEPTH = 8;

export function redactString(value: string): string {
  if (SIGNED_URL.test(value)) return "[REDACTED_SIGNED_URL]";
  return value
    .replace(TOKEN_PATH, `$1${REDACTED}`)
    .replace(TOKEN_QUERY, `$1${REDACTED}`)
    .replace(BEARER, `$1 ${REDACTED}`);
}

function serializeError(error: Error, seen: WeakSet<object>, depth: number): LogContext {
  const out: LogContext = {
    name: error.name,
    message: redactString(error.message),
  };
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" || typeof code === "number") out.code = code;
  if (process.env.NODE_ENV !== "production" && error.stack) {
    out.stack = redactString(error.stack);
  }
  if (error.cause !== undefined) out.cause = redactValue(error.cause, seen, depth + 1);
  return out;
}

function redactValue(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (typeof value === "string") return redactString(value);
  if (value === null || typeof value !== "object") {
    return typeof value === "bigint" ? value.toString() : value;
  }
  if (depth >= MAX_DEPTH) return "[Truncated]";
  if (seen.has(value)) return "[Circular]";
  seen.add(value);

  if (value instanceof Error) return serializeError(value, seen, depth);
  if (value instanceof Date) return value.toISOString();
  if (value instanceof URL) return redactString(value.toString());
  if (Array.isArray(value)) return value.map((item) => redactValue(item, seen, depth + 1));
  if (value instanceof Headers) {
    return redactValue(Object.fromEntries(value.entries()), seen, depth + 1);
  }

  const out: LogContext = {};
  for (const [key, child] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(child, seen, depth + 1);
  }
  return out;
}

/** Deep-copies `value` with secrets removed. Safe for circular structures. */
export function redact<T>(value: T): T extends string ? string : unknown {
  return redactValue(value, new WeakSet(), 0) as T extends string ? string : unknown;
}

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const consoleSink: LogSink = (level, line) => {
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

export type Logger = {
  [L in LogLevel]: (msg: string, context?: LogContext) => void;
} & { child: (context: LogContext) => Logger };

export function createLogger(
  options: { context?: LogContext; sink?: LogSink; minLevel?: LogLevel } = {},
): Logger {
  const baseContext = options.context ?? {};
  const sink = options.sink ?? consoleSink;
  const minLevel = options.minLevel ?? (process.env.NODE_ENV === "production" ? "info" : "debug");

  const write = (level: LogLevel, msg: string, context?: LogContext) => {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) return;
    const safeContext = redact({ ...baseContext, ...context }) as LogContext;
    const record: LogRecord = {
      ...safeContext,
      level,
      time: new Date().toISOString(),
      msg: redactString(msg),
    };
    sink(level, JSON.stringify(record));
  };

  return {
    debug: (msg, context) => write("debug", msg, context),
    info: (msg, context) => write("info", msg, context),
    warn: (msg, context) => write("warn", msg, context),
    error: (msg, context) => write("error", msg, context),
    child: (context) => createLogger({ ...options, context: { ...baseContext, ...context } }),
  };
}

export const logger = createLogger();
