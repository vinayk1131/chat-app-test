import { plainToInstance, Type } from 'class-transformer';
import {
  Contains,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  IsOptional,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsString()
  @Matches(/^mysql:\/\//, { message: 'DATABASE_URL must be a mysql:// connection string' })
  DATABASE_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  DB_CONNECTION_LIMIT: number = 10;

  @IsString()
  @IsNotEmpty()
  FIREBASE_PROJECT_ID!: string;

  @IsEmail()
  FIREBASE_CLIENT_EMAIL!: string;

  @IsString()
  @Contains('PRIVATE KEY', { message: 'FIREBASE_PRIVATE_KEY must be a PEM private key' })
  FIREBASE_PRIVATE_KEY!: string;

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @MinLength(32)
  JWT_REFRESH_SECRET!: string;

  @IsOptional()
  @IsString()
  @MinLength(32)
  LOCAL_TEST_AUTH_KEY?: string;
}

/** Used by ConfigModule: fail fast at boot instead of at the first request that needs a value. */
export function validateEnv(raw: Record<string, unknown>): EnvironmentVariables {
  const config = plainToInstance(EnvironmentVariables, raw, { enableImplicitConversion: true });
  const errors = validateSync(config);
  if (config.JWT_ACCESS_SECRET && config.JWT_ACCESS_SECRET === config.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }
  if (config.NODE_ENV === NodeEnv.Production && config.LOCAL_TEST_AUTH_KEY) {
    throw new Error('LOCAL_TEST_AUTH_KEY must not be set when NODE_ENV=production');
  }
  if (errors.length > 0) {
    const lines = errors.map((e) => `  - ${e.property}: ${Object.values(e.constraints ?? {}).join('; ')}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return config;
}

/** Typed ConfigService: `config.get('PORT', { infer: true })` returns number. */
export type AppConfigService = import('@nestjs/config').ConfigService<EnvironmentVariables, true>;
