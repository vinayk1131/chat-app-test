import { timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { unauthorized } from '../common/exceptions.js';
import { NodeEnv, type EnvironmentVariables } from '../config/env.validation.js';
import { AuthService } from './auth.service.js';
import { IS_PUBLIC_KEY, type AuthenticatedUser } from './auth.decorators.js';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (authorization) {
      const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
      if (!match) throw unauthorized('A valid bearer access token is required');
      request.user = await this.auth.authenticateAccessToken(match[1]!);
      return true;
    }

    if (this.isLocalTestRequest(request)) {
      const bodyIdentity =
        typeof request.body === 'object' && request.body !== null
          ? typeof request.body.userId === 'string'
            ? request.body.userId
            : typeof request.body.senderId === 'string'
              ? request.body.senderId
              : undefined
          : undefined;
      const pathUserId = typeof request.params.userId === 'string' ? request.params.userId : undefined;
      const userId =
        bodyIdentity ??
        pathUserId ??
        request.get('x-user-id');
      if (!userId || !isUUID(userId)) throw unauthorized('A valid userId is required for local test auth');
      request.user = { id: userId };
      return true;
    }

    throw unauthorized('A valid bearer access token is required');
  }

  private isLocalTestRequest(request: AuthenticatedRequest): boolean {
    if (this.config.get('NODE_ENV', { infer: true }) !== NodeEnv.Development) return false;
    if (!isLoopback(request.socket.remoteAddress)) return false;

    const expectedKey = this.config.get('LOCAL_TEST_AUTH_KEY', { infer: true });
    const providedKey = request.get('x-local-auth-key');
    if (!expectedKey || !providedKey) return false;

    const expected = Buffer.from(expectedKey);
    const provided = Buffer.from(providedKey);
    return expected.length === provided.length && timingSafeEqual(expected, provided);
  }
}

function isLoopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}
