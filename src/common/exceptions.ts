import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

/**
 * Every error response has the shape `{ error: { code, message, details? } }`.
 * These helpers attach a stable machine-readable `code` to Nest's built-in
 * exceptions; AllExceptionsFilter renders them.
 */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'CONTENTION'
  | 'INTERNAL_ERROR';

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export const validationError = (message: string, details?: unknown) =>
  new BadRequestException({ code: 'VALIDATION_ERROR', message, details } satisfies ErrorBody);

export const notFound = (resource: string, id?: string) =>
  new NotFoundException({
    code: 'NOT_FOUND',
    message: id ? `${resource} '${id}' not found` : `${resource} not found`,
  } satisfies ErrorBody);

export const forbidden = (message = 'You are not allowed to perform this action') =>
  new ForbiddenException({ code: 'FORBIDDEN', message } satisfies ErrorBody);

export const unauthorized = (message = 'Authentication is required') =>
  new UnauthorizedException({ code: 'UNAUTHORIZED', message } satisfies ErrorBody);

export const conflict = (message: string) => new ConflictException({ code: 'CONFLICT', message } satisfies ErrorBody);

/** Transient write contention: the client should retry (idempotently) after `retryAfterSeconds`. */
export class ContentionException extends ServiceUnavailableException {
  constructor(
    message = 'The chat is busy, please retry',
    public readonly retryAfterSeconds = 1,
  ) {
    super({ code: 'CONTENTION', message } satisfies ErrorBody);
  }
}
