import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ApiErrors } from '../common/api-errors.decorator.js';
import { ApiSuccessResponse } from '../common/api-success.decorator.js';
import { unauthorized } from '../common/exceptions.js';
import { NodeEnv, type EnvironmentVariables } from '../config/env.validation.js';
import { Public } from './auth.decorators.js';
import { AuthTokensDto, AuthUserDto, LoginDto, RegisterDto } from './auth.dto.js';
import { LogoutResponseDto } from './logout.dto.js';
import { AuthService, type AuthResult } from './auth.service.js';

const REFRESH_COOKIE = 'refreshToken';
const REFRESH_COOKIE_PATH = '/auth';
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function refreshCookieOptions(production: boolean) {
  return {
    httpOnly: true,
    secure: production,
    sameSite: 'strict' as const,
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  };
}

function setRefreshCookie(response: Response, token: string, production: boolean): void {
  response.cookie(REFRESH_COOKIE, token, refreshCookieOptions(production));
}

function clearRefreshCookie(response: Response, production: boolean): void {
  const options = {
    httpOnly: true,
    secure: production,
    sameSite: 'strict' as const,
    path: REFRESH_COOKIE_PATH,
  };
  response.clearCookie(REFRESH_COOKIE, options);
}

function readRefreshCookie(request: Request): string | null {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${REFRESH_COOKIE}=`));
  return cookie?.slice(REFRESH_COOKIE.length + 1) || null;
}

function tokenResponse(result: AuthResult): AuthTokensDto {
  return {
    accessToken: result.accessToken,
    tokenType: 'Bearer',
    expiresIn: result.expiresIn,
    user: result.user,
  };
}

@ApiTags('Authentication')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  private readonly production: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.production = config.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
  }

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register with email and password; log in separately to receive tokens' })
  @ApiSuccessResponse({ type: AuthUserDto, status: HttpStatus.CREATED })
  @ApiErrors(400, 409)
  async register(
    @Body() body: RegisterDto,
  ): Promise<AuthUserDto> {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with email and password' })
  @ApiSuccessResponse({ type: AuthTokensDto })
  @ApiErrors(400, 401)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthTokensDto> {
    const result = await this.auth.login(body.email, body.password);
    setRefreshCookie(response, result.refreshToken, this.production);
    return tokenResponse(result);
  }

  @Public()
  @Post('refresh')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the refresh cookie and issue a new access token' })
  @ApiSuccessResponse({ type: AuthTokensDto })
  @ApiErrors(401)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthTokensDto> {
    const refreshToken = readRefreshCookie(request);
    if (!refreshToken) {
      clearRefreshCookie(response, this.production);
      throw unauthorized('A refresh cookie is required');
    }
    const result = await this.auth.refresh(refreshToken);
    setRefreshCookie(response, result.refreshToken, this.production);
    return tokenResponse(result);
  }

  @Public()
  @Post('logout')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the current refresh session and clear its cookie' })
  @ApiSuccessResponse({ type: LogoutResponseDto })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoutResponseDto> {
    const refreshToken = readRefreshCookie(request);
    if (refreshToken) await this.auth.revoke(refreshToken);
    clearRefreshCookie(response, this.production);
    return { loggedOut: true };
  }
}
