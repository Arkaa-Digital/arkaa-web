import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

/** Frontend standard §5.1 (5): server problems reach screens only as `AppError`. */
export type AppErrorKind =
  'network' | 'validation' | 'unauthenticated' | 'forbidden' | 'not-found' | 'conflict' | 'server';

export interface FieldError {
  field: string;
  message: string;
}

const FALLBACK = 'Something went wrong. Try again or contact support.';
const NETWORK = 'The server cannot be reached. Check the connection and try again.';
/** Text that looks like a stack trace or exception dump is never shown. */
const UNSAFE = /(\bat [\w$.]+\(|Exception\b|\.java:\d+|\n\s+at\s)/;

export class AppError extends Error {
  constructor(
    readonly kind: AppErrorKind,
    readonly status: number,
    message: string,
    readonly code: string | null = null,
    readonly fieldErrors: FieldError[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

function kindOf(status: number): AppErrorKind {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 409) return 'conflict';
  if (status >= 400 && status < 500) return 'validation';
  return 'server';
}

const safeText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() && !UNSAFE.test(value) ? value.trim() : null;

/** "<JSON pointer>: <message>" as sent by services that validate a document (CORE-016). */
const LOCATED = /^(\/[^:]*)?: (.+)$/s;

function fieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (typeof entry === 'string') {
      const match = LOCATED.exec(entry);
      const text = safeText(match?.[2]);
      return match && text ? [{ field: match[1] ?? '', message: text }] : [];
    }
    if (typeof entry !== 'object' || entry === null) return [];
    const { field, message } = entry as Record<string, unknown>;
    const text = safeText(message);
    return typeof field === 'string' && text ? [{ field, message: text }] : [];
  });
}

/** Maps an HTTP failure (RFC 9457 ProblemDetail body when present) to a typed `AppError`. */
export function toAppError(response: HttpErrorResponse): AppError {
  const kind = kindOf(response.status);
  if (kind === 'network') return new AppError(kind, 0, NETWORK);
  const body: Record<string, unknown> =
    typeof response.error === 'object' && response.error !== null
      ? (response.error as Record<string, unknown>)
      : {};
  const message = safeText(body['detail']) ?? safeText(body['title']) ?? FALLBACK;
  const code = typeof body['code'] === 'string' ? body['code'] : null;
  return new AppError(kind, response.status, message, code, fieldErrors(body['errors']));
}

export const errorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) =>
      throwError(() => (error instanceof HttpErrorResponse ? toAppError(error) : error)),
    ),
  );
