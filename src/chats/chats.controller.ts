import { Body, Controller, Get, HttpStatus, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../auth/auth.decorators.js';
import { forbidden } from '../common/exceptions.js';
import { ApiErrors } from '../common/api-errors.decorator.js';
import { ApiSuccessResponse } from '../common/api-success.decorator.js';
import { ChatsService } from './chats.service.js';
import {
  ChatDetailsResponseDto,
  ChatParamsDto,
  CreateDirectChatDto,
  CreateDirectChatResponseDto,
  ListUserChatsQueryDto,
  UserChatsResponseDto,
  UserParamsDto,
} from './dto/chats.dto.js';

@ApiTags('Chats')
@ApiBearerAuth()
@Controller()
export class ChatsController {
  constructor(private readonly chats: ChatsService) {}

  @Post('chat/create')
  @ApiOperation({
    summary: 'Create or get a 1:1 chat',
    description:
      'Returns the existing chat for the pair if there is one (in either user order), otherwise creates it. Safe under concurrent calls.',
  })
  @ApiSuccessResponse({ type: CreateDirectChatResponseDto, status: HttpStatus.CREATED, description: 'Chat created' })
  @ApiSuccessResponse({ type: CreateDirectChatResponseDto, description: 'Chat already existed' })
  @ApiErrors(400, 404)
  async createDirect(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateDirectChatDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CreateDirectChatResponseDto> {
    if (user.id !== body.userAId && user.id !== body.userBId) {
      throw forbidden('You must be one of the users in the direct chat');
    }
    const { chat, created } = await this.chats.createOrGetDirectChat(body.userAId, body.userBId);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return { chatId: chat.id, created };
  }

  @Get('user/:userId/chats')
  @ApiOperation({
    summary: "List a user's chats",
    description: 'Most recently active first, with member IDs. Paginate with `cursor`.',
  })
  @ApiSuccessResponse({ type: UserChatsResponseDto })
  @ApiErrors(400, 404)
  async listUserChats(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { userId }: UserParamsDto,
    @Query() query: ListUserChatsQueryDto,
  ): Promise<UserChatsResponseDto> {
    if (user.id !== userId) throw forbidden('You can only list your own chats');
    const { chats, nextCursor } = await this.chats.listUserChats(userId, query.limit, query.cursor);
    return {
      chats: chats.map((c) => ({
        chatId: c.id,
        type: c.type,
        memberIds: c.memberIds,
        createdAt: c.createdAt,
        lastActivityAt: c.lastActivityAt,
      })),
      nextCursor,
    };
  }

  @Get('chat/:chatId')
  @ApiOperation({ summary: 'Get a direct chat with its members' })
  @ApiSuccessResponse({ type: ChatDetailsResponseDto })
  @ApiErrors(400, 403, 404)
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { chatId }: ChatParamsDto,
  ): Promise<ChatDetailsResponseDto> {
    const chat = await this.chats.getChatWithMembers(chatId, user.id);
    return {
      chatId: chat.id,
      type: chat.type,
      createdBy: chat.createdById,
      createdAt: chat.createdAt,
      lastActivityAt: chat.lastActivityAt,
      members: chat.members,
    };
  }
}
