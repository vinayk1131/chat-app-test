import { Injectable } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Returns the subset of `ids` that do not exist. */
  async findMissingIds(ids: readonly string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const found = await this.prisma.user.findMany({ where: { id: { in: [...ids] } }, select: { id: true } });
    const existing = new Set(found.map((u) => u.id));
    return ids.filter((id) => !existing.has(id));
  }
}
