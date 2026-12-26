import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBase64, IsInt, IsOptional, IsUUID, Max, MaxLength, Min } from 'class-validator';

const UUID_EXAMPLE = 'badf0bb9-71f4-41ef-b2fb-88db0cf6b669';
const UUID_EXAMPLE_2 = '970282e1-2b77-4b37-950d-e470197c43ea';
const CHAT_ID_EXAMPLE = '6abae1ba-ec32-4371-927e-b6b11870a5f3';

// ---- Requests ----

export class CreateDirectChatDto {
  /** @example "badf0bb9-71f4-41ef-b2fb-88db0cf6b669" */
  @IsUUID()
  userAId!: string;

  /** Must differ from userAId. Order doesn't matter. @example "970282e1-2b77-4b37-950d-e470197c43ea" */
  @IsUUID()
  userBId!: string;
}

export class ChatParamsDto {
  /** @example "6abae1ba-ec32-4371-927e-b6b11870a5f3" */
  @IsUUID()
  chatId!: string;
}

export class UserParamsDto {
  /** @example "badf0bb9-71f4-41ef-b2fb-88db0cf6b669" */
  @IsUUID()
  userId!: string;
}

export class ListUserChatsQueryDto {
  @ApiPropertyOptional({ description: 'Page size (1-100).', default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  /** `nextCursor` from the previous page. */
  @IsOptional()
  @IsBase64({ urlSafe: true })
  @MaxLength(512)
  cursor?: string;
}

// ---- Responses ----

export class CreateDirectChatResponseDto {
  @ApiProperty({ example: CHAT_ID_EXAMPLE })
  chatId!: string;

  /** true if this call created the chat, false if it already existed. */
  created!: boolean;
}

export class ChatSummaryDto {
  @ApiProperty({ example: CHAT_ID_EXAMPLE })
  chatId!: string;

  @ApiProperty({ enum: ['direct'], example: 'direct' })
  type!: 'direct';

  @ApiProperty({ example: [UUID_EXAMPLE, UUID_EXAMPLE_2] })
  memberIds!: string[];

  createdAt!: Date;

  /** Time of the last message, or creation time if there are no messages yet. */
  lastActivityAt!: Date;
}

export class UserChatsResponseDto {
  /** Most recently active first. */
  @ApiProperty({ type: [ChatSummaryDto] })
  chats!: ChatSummaryDto[];

  /** Pass as `?cursor=` to get the next page; null on the last page. */
  @ApiProperty({ type: String, nullable: true, example: null })
  nextCursor!: string | null;
}

export class ChatMemberDto {
  @ApiProperty({ example: UUID_EXAMPLE })
  userId!: string;

  joinedAt!: Date;
}

export class ChatDetailsResponseDto {
  @ApiProperty({ example: CHAT_ID_EXAMPLE })
  chatId!: string;

  @ApiProperty({ enum: ['direct'], example: 'direct' })
  type!: 'direct';

  @ApiProperty({ example: UUID_EXAMPLE })
  createdBy!: string;

  createdAt!: Date;

  lastActivityAt!: Date;

  @ApiProperty({ type: [ChatMemberDto] })
  members!: ChatMemberDto[];
}

