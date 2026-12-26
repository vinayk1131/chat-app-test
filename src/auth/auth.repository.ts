import { Injectable } from '@nestjs/common';
import type { RefreshSession, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findUserById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  createUser(input: { email: string; passwordHash: string; displayName: string | null }): Promise<User> {
    return this.prisma.user.create({ data: input });
  }

  createSession(input: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<RefreshSession> {
    return this.prisma.refreshSession.create({ data: input });
  }

  findSession(id: string): Promise<RefreshSession | null> {
    return this.prisma.refreshSession.findUnique({ where: { id } });
  }

  async rotateSession(id: string, previousHash: string, tokenHash: string, expiresAt: Date): Promise<number> {
    const { count } = await this.prisma.refreshSession.updateMany({
      where: { id, tokenHash: previousHash, expiresAt: { gt: new Date() } },
      data: { tokenHash, expiresAt },
    });
    return count;
  }

  async revokeSession(id: string, userId: string, tokenHash: string): Promise<number> {
    const { count } = await this.prisma.refreshSession.deleteMany({ where: { id, userId, tokenHash } });
    return count;
  }
}
