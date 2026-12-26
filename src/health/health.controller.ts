import { Controller, Get, Inject, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { type Firestore } from 'firebase-admin/firestore';
import { Public } from '../auth/auth.decorators.js';
import { ApiSuccessResponse } from '../common/api-success.decorator.js';
import { FIRESTORE } from '../firebase/firebase.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthStatusDto, ReadinessStatusDto } from './health.dto.js';

@ApiTags('Health')
@Controller()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(FIRESTORE) private readonly firestore: Firestore,
  ) {}

  @Get('health')
  @Public()
  @ApiOperation({ summary: 'Liveness: the process is up' })
  @ApiSuccessResponse({ type: HealthStatusDto })
  health() {
    return { status: 'ok' };
  }

  @Get('ready')
  @Public()
  @ApiOperation({ summary: 'Readiness: MySQL and Firestore are reachable' })
  @ApiSuccessResponse({ type: ReadinessStatusDto })
  @ApiServiceUnavailableResponse({ description: 'A database is unavailable' })
  async ready() {
    try {
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.firestore.collection('chats').limit(1).get()]);
      return { status: 'ready' };
    } catch (error) {
      this.logger.error(
        'Database readiness check failed',
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException({ code: 'INTERNAL_ERROR', message: 'Database unavailable' });
    }
  }
}
