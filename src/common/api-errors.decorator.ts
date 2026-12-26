import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from './dto/error-response.dto.js';

const DESCRIPTIONS = {
  400: 'Validation failed (`VALIDATION_ERROR`)',
  401: 'A valid access token or refresh cookie is required (`UNAUTHORIZED`)',
  403: 'User is not allowed: not a chat member or not the message sender (`FORBIDDEN`)',
  404: 'Chat, user or message not found (`NOT_FOUND`)',
  409: 'Conflicting state (`CONFLICT`)',
  503: 'Write contention on a busy chat; retry after `Retry-After` seconds (`CONTENTION`)',
} as const;

type DocumentedStatus = keyof typeof DESCRIPTIONS;

/** Documents the error responses an endpoint can return, all with the shared error shape. */
export const ApiErrors = (...statuses: DocumentedStatus[]) =>
  applyDecorators(...statuses.map((status) => ApiResponse({ status, description: DESCRIPTIONS[status], type: ErrorResponseDto })));
