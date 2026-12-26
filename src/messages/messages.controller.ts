import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../auth/auth.decorators.js';
import { forbidden } from '../common/exceptions.js';
import type { Response } from 'express';
import { ChatParamsDto } from '../chats/dto/chats.dto.js';
import { ApiErrors } from '../common/api-errors.decorator.js';
import { ApiSuccessResponse } from '../common/api-success.decorator.js';
import {
  EditMessageDto,
  LastSeenListResponseDto,
  ListMessagesQueryDto,
  MarkMessageReadDto,
  MessageDto,
  MessageParamsDto,
  MessagesPageDto,
  ReadReceiptResponseDto,
  SendMessageDto,
  UpdateLastSeenDto,
  UpdateLastSeenResponseDto,
} from './dto/messages.dto.js';
import { MessagesService } from './messages.service.js';

@ApiTags('Messages')
@ApiBearerAuth()
@Controller('chat/:chatId')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Post('message/send')
  @ApiOperation({
    summary: 'Send a message',
    description:
      'Stores the message in Firestore with a server timestamp and the next per-chat `seq`. Send a `clientMessageId` to make retries safe.',
  })
  @ApiSuccessResponse({ type: MessageDto, status: HttpStatus.CREATED, description: 'Message created' })
  @ApiSuccessResponse({ type: MessageDto, description: 'Retry with an existing clientMessageId: the original message' })
  @ApiErrors(400, 403, 404, 409, 503)
  async send(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId }: ChatParamsDto,
    @Body() body: SendMessageDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MessageDto> {
    if (body.senderId && body.senderId !== user.id) throw forbidden('senderId must match the authenticated user');
    const { message, created } = await this.messages.send({
      chatId,
      senderId: user.id,
      text: body.text,
      clientMessageId: body.clientMessageId,
    });
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return message;
  }

  @Get('messages')
  @ApiOperation({
    summary: 'Get messages',
    description: 'The most recent `limit` messages, oldest first. Pass `nextCursor` as `before` to load older ones.',
  })
  @ApiSuccessResponse({ type: MessagesPageDto })
  @ApiErrors(400, 403, 404)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId }: ChatParamsDto,
    @Query() q: ListMessagesQueryDto,
  ): Promise<MessagesPageDto> {
    const { messages, nextBeforeSeq } = await this.messages.list({
      chatId,
      limit: q.limit,
      beforeSeq: q.before,
      requesterId: user.id,
    });
    return { messages, nextCursor: nextBeforeSeq };
  }

  @Post('message/:messageId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a message as read',
    description: "Records a read receipt in Firestore. Idempotent: the first read time is kept. A sender's own messages are not recorded.",
  })
  @ApiSuccessResponse({ type: ReadReceiptResponseDto })
  @ApiErrors(400, 403, 404, 503)
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId, messageId }: MessageParamsDto,
    @Body() body: MarkMessageReadDto,
  ): Promise<ReadReceiptResponseDto> {
    if (body?.userId && body.userId !== user.id) throw forbidden('userId must match the authenticated user');
    const result = await this.messages.markRead(chatId, messageId, user.id);
    return { chatId, messageId, userId: user.id, ...result };
  }

  @Post('lastseen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update last seen message',
    description: "Moves the user's last-seen pointer in Firestore. It only moves forward: an older message is ignored.",
  })
  @ApiSuccessResponse({ type: UpdateLastSeenResponseDto })
  @ApiErrors(400, 403, 404, 503)
  async updateLastSeen(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId }: ChatParamsDto,
    @Body() body: UpdateLastSeenDto,
  ): Promise<UpdateLastSeenResponseDto> {
    if (body?.userId && body.userId !== user.id) throw forbidden('userId must match the authenticated user');
    const { lastSeen, updated } = await this.messages.updateLastSeen(chatId, user.id, body.messageId);
    return { chatId, ...lastSeen, updated };
  }

  @Get('lastseen')
  @ApiOperation({ summary: "Get every member's last seen message" })
  @ApiSuccessResponse({ type: LastSeenListResponseDto })
  @ApiErrors(400, 403, 404)
  async listLastSeen(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId }: ChatParamsDto,
  ): Promise<LastSeenListResponseDto> {
    return { chatId, members: await this.messages.listLastSeen(chatId, user.id) };
  }

  // --- Bonus: edit / delete ---

  @Patch('message/:messageId')
  @ApiOperation({ summary: 'Edit a message', description: 'Sender only. Keeps its position (`seq`) and sets `editedAt`.' })
  @ApiSuccessResponse({ type: MessageDto })
  @ApiErrors(400, 403, 404, 409, 503)
  edit(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId, messageId }: MessageParamsDto,
    @Body() body: EditMessageDto,
  ): Promise<MessageDto> {
    return this.messages.edit(chatId, messageId, user.id, body.text);
  }

  @Delete('message/:messageId')
  @ApiOperation({
    summary: 'Delete a message',
    description: 'Soft delete: the message stays in place with `deleted: true` and `text: null`. Sender only.',
  })
  @ApiSuccessResponse({ type: MessageDto })
  @ApiErrors(400, 403, 404, 503)
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId, messageId }: MessageParamsDto,
  ): Promise<MessageDto> {
    return this.messages.delete(chatId, messageId, user.id);
  }
}
