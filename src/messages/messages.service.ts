import { Injectable, Logger } from '@nestjs/common';
import { ChatsService } from '../chats/chats.service.js';
import { type LastSeen, type Message, MessagesRepository } from './messages.repository.js';

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    private readonly messages: MessagesRepository,
    private readonly chats: ChatsService,
  ) {}

  async send(input: {
    chatId: string;
    senderId: string;
    text: string;
    clientMessageId?: string | undefined;
  }): Promise<{ message: Message; created: boolean }> {
    await this.chats.requireMember(input.chatId, input.senderId);
    const result = await this.messages.create(input);

    if (result.created) {
      // Cross-store write: Firestore is the source of truth for the message;
      // MySQL's last_activity_at only drives chat-list ordering. Don't fail
      // the request if it lags; the update is monotonic, so it's retry-safe.
      // App clock (not Firestore's server time) so it's comparable with the
      // other MySQL timestamps, which Prisma also stamps from this clock.
      try {
        await this.chats.touchActivity(input.chatId, new Date());
      } catch (err) {
        this.logger.warn(`Failed to update last_activity_at for chat ${input.chatId}: ${String(err)}`);
      }
    }
    return result;
  }

  async list(input: {
    chatId: string;
    limit: number;
    beforeSeq?: number | undefined;
    requesterId: string;
  }): Promise<{ messages: Message[]; nextBeforeSeq: number | null }> {
    await this.chats.requireMember(input.chatId, input.requesterId);
    return this.messages.list(input.chatId, { limit: input.limit, beforeSeq: input.beforeSeq });
  }

  async markRead(chatId: string, messageId: string, userId: string): Promise<{ readAt: string; updated: boolean }> {
    await this.chats.requireMember(chatId, userId);
    return this.messages.markRead(chatId, messageId, userId);
  }

  async updateLastSeen(
    chatId: string,
    userId: string,
    messageId: string,
  ): Promise<{ lastSeen: LastSeen; updated: boolean }> {
    await this.chats.requireMember(chatId, userId);
    return this.messages.updateLastSeen(chatId, userId, messageId);
  }

  async listLastSeen(chatId: string, requesterId: string): Promise<LastSeen[]> {
    await this.chats.requireMember(chatId, requesterId);
    return this.messages.listLastSeen(chatId);
  }

  async edit(chatId: string, messageId: string, userId: string, text: string): Promise<Message> {
    await this.chats.requireMember(chatId, userId);
    return this.messages.edit(chatId, messageId, userId, text);
  }

  /** Users can delete only their own messages. */
  async delete(chatId: string, messageId: string, userId: string): Promise<Message> {
    await this.chats.requireMember(chatId, userId);
    return this.messages.softDelete(chatId, messageId, (senderId) => senderId === userId);
  }
}
