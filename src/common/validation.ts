import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { validationError } from './exceptions.js';

/** Flattens nested class-validator errors into `[{ path, message }]`. */
function flatten(errors: ValidationError[], parent = ''): { path: string; message: string }[] {
  return errors.flatMap((e) => {
    const path = parent ? `${parent}.${e.property}` : e.property;
    const own = Object.values(e.constraints ?? {}).map((message) => ({ path, message }));
    return [...own, ...flatten(e.children ?? [], path)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => validationError('Request validation failed', flatten(errors)),
  });
}

/** Trims string input before validation (so "   " fails @IsNotEmpty). */
export const Trim = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

/** Firestore auto-IDs are 20 chars; client-supplied IDs are UUIDs. '/' (path separator) is never allowed. */
export const MESSAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
