import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { AppError, toAppError } from './http-errors';

const problem = (status: number, body: unknown) =>
  new HttpErrorResponse({
    status,
    error: body,
    url: '/api/v1/patients',
    headers: new HttpHeaders({ 'Content-Type': 'application/problem+json' }),
  });

describe('toAppError', () => {
  it('maps an RFC 9457 problem to a typed error with field errors', () => {
    const error = toAppError(
      problem(422, {
        type: 'https://arkaa.example/problems/validation',
        title: 'Validation failed',
        status: 422,
        detail: 'Mobile number is not valid',
        code: 'PAT_VALIDATION',
        errors: [{ field: 'mobile', message: 'Enter a 10-digit number' }],
      }),
    );
    expect(error).toBeInstanceOf(AppError);
    expect(error.kind).toBe('validation');
    expect(error.status).toBe(422);
    expect(error.code).toBe('PAT_VALIDATION');
    expect(error.message).toBe('Mobile number is not valid');
    expect(error.fieldErrors).toEqual([{ field: 'mobile', message: 'Enter a 10-digit number' }]);
  });

  it('classifies status codes', () => {
    expect(toAppError(problem(401, {})).kind).toBe('unauthenticated');
    expect(toAppError(problem(403, {})).kind).toBe('forbidden');
    expect(toAppError(problem(404, {})).kind).toBe('not-found');
    expect(toAppError(problem(409, {})).kind).toBe('conflict');
    expect(toAppError(problem(400, {})).kind).toBe('validation');
    expect(toAppError(problem(503, {})).kind).toBe('server');
    expect(toAppError(new HttpErrorResponse({ status: 0 })).kind).toBe('network');
  });

  it('never surfaces raw server text such as stack traces', () => {
    const html = toAppError(problem(500, 'java.lang.IllegalStateException\n\tat com.example.X'));
    expect(html.message).toBe('Something went wrong. Try again or contact support.');
    const trace = toAppError(
      problem(500, { title: 'Error', detail: 'at com.example.Service.run(X.java:12)' }),
    );
    expect(trace.message).toBe('Error');
    expect(JSON.stringify(trace)).not.toContain('X.java');
  });

  it('reads "<pointer>: <message>" strings as field errors', () => {
    const error = toAppError(
      problem(422, { errors: ['/steps/1/expression: required', ': schemaVersion missing'] }),
    );
    expect(error.fieldErrors).toEqual([
      { field: '/steps/1/expression', message: 'required' },
      { field: '', message: 'schemaVersion missing' },
    ]);
  });

  it('ignores malformed field errors', () => {
    const error = toAppError(
      problem(422, { errors: [{ field: 1 }, 'x', { field: 'a', message: 'b' }] }),
    );
    expect(error.fieldErrors).toEqual([{ field: 'a', message: 'b' }]);
  });
});
