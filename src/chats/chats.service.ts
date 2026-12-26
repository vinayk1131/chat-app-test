import { Injectable } from '@nestjs/common';
import { forbidden, notFound, validationError } from '../common/exceptions.js';
import type { Chat } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { type ChatListCursor, type ChatMemberView, ChatsRepository, type ChatWithMembers } from './chats.repository.js';

export function encodeCursor(c: ChatListCursor): string {
  return Buffer.from(JSON.stringify({ a: c.activity.toISOString(), i: c.id })).toString('base64url');
}

export function decodeCursor(raw: string): ChatListCursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof parsed === 'object' && parsed !== null && 'a' in parsed && 'i' in parsed) {
      const { a, i } = parsed as { a: unknown; i: unknown };
      const activity = typeof a === 'string' ? new Date(a) : null;
      if (activity && !Number.isNaN(activity.getTime()) && typeof i === 'string' && i.length === 36) {
        return { activity, id: i };
      }
    }
  } catch {
    // fall through
  }
  throw validationError('Invalid cursor');
}

@Injectable()
export class ChatsService {
  constructor(
    private readonly chats: ChatsRepository,
    private readonly users: UsersService,
  ) {}

  async createOrGetDirectChat(userAId: string, userBId: string): Promise<{ chat: Chat; created: boolean }> {
    if (userAId === userBId) throw validationError('A direct chat needs two different users');
    await this.users.assertExist([userAId, userBId]);
    return this.chats.findOrCreateDirect(userAId, userBId);
  }

  async listUserChats(
    userId: string,
    limit: number,
    rawCursor: string | undefined,
  ): Promise<{ chats: ChatWithMembers[]; nextCursor: string | null }> {
    const cursor = rawCursor ? decodeCursor(rawCursor) : null;
    await this.users.getById(userId);
    const { chats, nextCursor } = await this.chats.listForUser(userId, limit, cursor);
    return { chats, nextCursor: nextCursor ? encodeCursor(nextCursor) : null };
  }

  async getChat(chatId: string): Promise<Chat> {
    const chat = await this.chats.findById(chatId);
    if (!chat) throw notFound('Chat', chatId);
    return chat;
  }

  /**
   * Central authorisation check for every chat-scoped operation:
   * 404 for an unknown chat, 403 for a non-member.
   */
  async requireMember(chatId: string, userId: string): Promise<{ chat: Chat }> {
    const chat = await this.getChat(chatId);
    if (!(await this.chats.isMember(chatId, userId))) throw forbidden('User is not a member of this chat');
    return { chat };
  }

  async getChatWithMembers(chatId: string, requesterId: string): Promise<Chat & { members: ChatMemberView[] }> {
    const { chat } = await this.requireMember(chatId, requesterId);
    return { ...chat, members: await this.chats.listMembers(chatId) };
  }

  /** Recency bump used after a message is written to Firestore. */
  touchActivity(chatId: string, at: Date): Promise<void> {
    return this.chats.touchActivity(chatId, at);
  }
}
