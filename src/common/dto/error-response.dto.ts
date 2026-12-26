import { ApiProperty } from '@nestjs/swagger';

export class ErrorDetailDto {
  /** Field that failed validation. @example "userAId" */
  path!: string;

  /** @example "userAId must be a UUID" */
  message!: string;
}

export class ErrorBodyDto {
  @ApiProperty({
    enum: ['VALIDATION_ERROR', 'UNAUTHORIZED', 'NOT_FOUND', 'FORBIDDEN', 'CONFLICT', 'CONTENTION', 'INTERNAL_ERROR'],
    example: 'NOT_FOUND',
  })
  code!: string;

  /** @example "Chat '4a090d83-5a8a-45d9-8beb-c522046ebb29' not found" */
  message!: string;

  /** Field-level validation errors (VALIDATION_ERROR only). */
  details?: ErrorDetailDto[];
}

/** Shape of every error response. */
export class ErrorResponseDto {
  error!: ErrorBodyDto;
}
