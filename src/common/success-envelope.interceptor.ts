import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';

export interface SuccessEnvelope<T> {
  success: true;
  message: 'Success';
  data: T;
}

@Injectable()
export class SuccessEnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<SuccessEnvelope<unknown>> {
    return next.handle().pipe(
      map((data: unknown): SuccessEnvelope<unknown> => ({
        success: true,
        message: 'Success',
        data,
      })),
    );
  }
}
