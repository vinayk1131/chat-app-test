import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

export function ApiSuccessResponse(options: {
  type: Type<unknown>;
  status?: number;
  description?: string;
}): MethodDecorator {
  return applyDecorators(
    ApiExtraModels(options.type),
    ApiResponse({
      status: options.status ?? 200,
      description: options.description,
      schema: {
        type: 'object',
        required: ['success', 'message', 'data'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Success' },
          data: { $ref: getSchemaPath(options.type) },
        },
      },
    }),
  );
}
