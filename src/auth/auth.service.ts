import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify, SignJWT } from 'jose';
import { conflict, unauthorized } from '../common/exceptions.js';
import type { User } from '../generated/prisma/client.js';
import { NodeEnv, type EnvironmentVariables } from '../config/env.validation.js';
import { isUniqueViolation } from '../prisma/prisma.service.js';
import { AuthRepository } from './auth.repository.js';
import { hashPassword, verifyPassword } from './password.js';

const DEVELOPMENT_ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60;
const PRODUCTION_ACCESS_TOKEN_TTL_SECONDS = 30 * 60;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ISSUER = 'chat-backend';
const AUDIENCE = 'chat-backend-api';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
  expiresIn: number;
}

function toAuthUser(user: User): AuthUser {
  if (!user.email) throw new Error(`User ${user.id} has no email address`);
  return { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt };
}

const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');

function hashesMatch(first: string, second: string): boolean {
  const a = Buffer.from(first, 'hex');
  const b = Buffer.from(second, 'hex');
  return a.length === b.length && a.length === 32 && timingSafeEqual(a, b);
}

@Injectable()
export class AuthService {
  private readonly accessKey: Uint8Array;
  private readonly refreshKey: Uint8Array;
  private readonly accessTokenTtlSeconds: number;

  constructor(
    private readonly auth: AuthRepository,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.accessKey = new TextEncoder().encode(config.get('JWT_ACCESS_SECRET', { infer: true }));
    this.refreshKey = new TextEncoder().encode(config.get('JWT_REFRESH_SECRET', { infer: true }));
    // Keep local testing convenient; production access tokens remain short-lived.
    this.accessTokenTtlSeconds =
      config.get('NODE_ENV', { infer: true }) === NodeEnv.Production
        ? PRODUCTION_ACCESS_TOKEN_TTL_SECONDS
        : DEVELOPMENT_ACCESS_TOKEN_TTL_SECONDS;
  }

  async register(input: {
    email: string;
    password: string;
    displayName?: string | undefined;
  }): Promise<AuthUser> {
    let user: User;
    try {
      user = await this.auth.createUser({
        email: input.email.trim().toLowerCase(),
        passwordHash: await hashPassword(input.password),
        displayName: input.displayName ?? null,
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('An account with this email already exists');
      throw err;
    }
    return toAuthUser(user);
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.auth.findUserByEmail(email.trim().toLowerCase());
    if (!(await verifyPassword(password, user?.passwordHash ?? null)) || !user) {
      throw unauthorized('Invalid email or password');
    }
    return this.createSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = await this.verifyToken(refreshToken, this.refreshKey);
    if (payload.type !== 'refresh' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
      throw unauthorized('Invalid refresh token');
    }

    const session = await this.auth.findSession(payload.sid);
    const previousHash = tokenHash(refreshToken);
    if (
      !session ||
      session.userId !== payload.sub ||
      session.expiresAt.getTime() <= Date.now() ||
      !hashesMatch(session.tokenHash, previousHash)
    ) {
      throw unauthorized('Invalid refresh token');
    }

    const user = await this.auth.findUserById(session.userId);
    if (!user || !user.email) throw unauthorized('Invalid refresh token');

    const nextRefreshToken = await this.signRefreshToken(user.id, session.id);
    const nextExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    const rotated = await this.auth.rotateSession(session.id, previousHash, tokenHash(nextRefreshToken), nextExpiresAt);
    if (rotated !== 1) throw unauthorized('Refresh token has already been used');

    return {
      accessToken: await this.signAccessToken(user.id),
      refreshToken: nextRefreshToken,
      user: toAuthUser(user),
      expiresIn: this.accessTokenTtlSeconds,
    };
  }

  async revoke(refreshToken: string): Promise<void> {
    let payload;
    try {
      payload = await this.verifyToken(refreshToken, this.refreshKey);
    } catch (err) {
      if (err instanceof UnauthorizedException) return;
      throw err;
    }
    if (payload.type !== 'refresh' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return;
    await this.auth.revokeSession(payload.sid, payload.sub, tokenHash(refreshToken));
  }

  async authenticateAccessToken(accessToken: string): Promise<{ id: string }> {
    const payload = await this.verifyToken(accessToken, this.accessKey);
    if (payload.type !== 'access' || typeof payload.sub !== 'string') {
      throw unauthorized('Invalid access token');
    }
    return { id: payload.sub };
  }

  private async createSession(user: User): Promise<AuthResult> {
    const sessionId = randomUUID();
    const refreshToken = await this.signRefreshToken(user.id, sessionId);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    await this.auth.createSession({
      id: sessionId,
      userId: user.id,
      tokenHash: tokenHash(refreshToken),
      expiresAt,
    });
    return {
      accessToken: await this.signAccessToken(user.id),
      refreshToken,
      user: toAuthUser(user),
      expiresIn: this.accessTokenTtlSeconds,
    };
  }

  private signAccessToken(userId: string): Promise<string> {
    return new SignJWT({ type: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(userId)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + this.accessTokenTtlSeconds)
      .sign(this.accessKey);
  }

  private signRefreshToken(userId: string, sessionId: string): Promise<string> {
    return new SignJWT({ type: 'refresh', sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(userId)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(this.refreshKey);
  }

  private async verifyToken(token: string, key: Uint8Array) {
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      return payload;
    } catch {
      throw unauthorized('Invalid or expired token');
    }
  }
}
