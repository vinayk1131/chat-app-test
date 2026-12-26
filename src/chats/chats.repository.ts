import { Injectable } from '@nestjs/common';
import type { Chat } from '../generated/prisma/client.js';
import { isUniqueViolation, PrismaService, type PrismaTx } from '../prisma/prisma.service.js';

export interface ChatWithMembers extends Chat {
  memberIds: string[];
}

export interface ChatMemberView {
  userId: string;
  joinedAt: Date;
}

export interface ChatListCursor {
  activity: Date;
  id: string;
}

/** Canonical, order-independent key for a pair of users. */
export const directKey = (a: string, b: string): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

const MEMBER_ORDER = [{ joinedAt: 'asc' as const }, { userId: 'asc' as const }];

@Injectable()
export class ChatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Race-safe "create or get". The fast path reads; on a miss we insert, and
   * the unique index on direct_key decides any race: a concurrent loser gets
   * P2002 (InnoDB makes it wait for the winner's commit first) and then reads
   * the winner's row.
   */
  async findOrCreateDirect(userAId: string, userBId: string): Promise<{ chat: Chat; created: boolean }> {
    const key = directKey(userAId, userBId);
    const existing = await this.prisma.chat.findUnique({ where: { directKey: key } });
    if (existing) return { chat: existing, created: false };

    try {
      const chat = await this.prisma.chat.create({
        data: {
          type: 'direct',
          directKey: key,
          createdById: userAId,
          members: { create: [{ userId: userAId }, { userId: userBId }] },
        },
      });
      return { chat, created: true };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const winner = await this.prisma.chat.findUnique({ where: { directKey: key } });
      if (!winner) throw err;
      return { chat: winner, created: false };
    }
  }

  findById(chatId: string, db: PrismaTx = this.prisma): Promise<Chat | null> {
    return db.chat.findFirst({ where: { id: chatId, type: 'direct' } });
  }

  async isMember(chatId: string, userId: string, db: PrismaTx = this.prisma): Promise<boolean> {
    const member = await db.chatMember.findUnique({
      where: { chatId_userId: { chatId, userId } },
      select: { userId: true },
    });
    return member !== null;
  }

  listMembers(chatId: string, db: PrismaTx = this.prisma): Promise<ChatMemberView[]> {
    return db.chatMember.findMany({
      where: { chatId },
      select: { userId: true, joinedAt: true },
      orderBy: MEMBER_ORDER,
    });
  }

  /** Keyset pagination on (last_activity_at DESC, id DESC); stable while rows are inserted. */
  async listForUser(
    userId: string,
    limit: number,
    cursor: ChatListCursor | null,
  ): Promise<{ chats: ChatWithMembers[]; nextCursor: ChatListCursor | null }> {
    const rows = await this.prisma.chat.findMany({
      where: {
        type: 'direct',
        members: { some: { userId } },
        ...(cursor && {
          OR: [
            { lastActivityAt: { lt: cursor.activity } },
            { lastActivityAt: cursor.activity, id: { lt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { members: { select: { userId: true }, orderBy: MEMBER_ORDER } },
    });

    const page = rows.slice(0, limit).map(({ members, ...chat }) => ({ ...chat, memberIds: members.map((m) => m.userId) }));
    const last = page[page.length - 1];
    return {
      chats: page,
      nextCursor: rows.length > limit && last ? { activity: last.lastActivityAt, id: last.id } : null,
    };
  }

  /** Monotonic, single-statement update: out-of-order calls never move activity backwards. */
  async touchActivity(chatId: string, at: Date): Promise<void> {
    await this.prisma.chat.updateMany({
      where: { id: chatId, lastActivityAt: { lt: at } },
      data: { lastActivityAt: at },
    });
  }
}
