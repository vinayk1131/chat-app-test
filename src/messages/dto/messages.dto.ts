import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { MESSAGE_ID_PATTERN, Trim } from '../../common/validation.js';

const MessageIdRule = () => Matches(MESSAGE_ID_PATTERN, { message: 'Invalid message id' });
const MESSAGE_ID_DOC = { pattern: MESSAGE_ID_PATTERN.source, example: 'ie0nzQKdzzw3aEGpptPR' };
const ALICE = 'badf0bb9-71f4-41ef-b2fb-88db0cf6b669';
const BOB = '970282e1-2b77-4b37-950d-e470197c43ea';
const CHAT_ID = '6abae1ba-ec32-4371-927e-b6b11870a5f3';

// ---- Requests ----

export class MessageParamsDto {
  /** @example "6abae1ba-ec32-4371-927e-b6b11870a5f3" */
  @IsUUID()
  chatId!: string;

  @ApiProperty(MESSAGE_ID_DOC)
  @MessageIdRule()
  messageId!: string;
}

export class SendMessageDto {
  /** Required with local header authentication; with bearer auth it must match the token user if supplied. */
  @ApiPropertyOptional({ example: ALICE })
  @IsOptional()
  @IsUUID()
  senderId?: string;

  /** Trimmed; 1-4000 characters. @example "Hi Bob!" */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Message text cannot be empty' })
  @MaxLength(4000)
  text!: string;

  /**
   * Optional idempotency key. Retrying with the same value returns the
   * original message (200) instead of creating a duplicate.
   * @example "3f1c2a8e-5b7d-4c9e-9a1f-2d6b8e4c7a10"
   */
  @IsOptional()
  @IsUUID()
  clientMessageId?: string;
}

export class ListMessagesQueryDto {
  @ApiPropertyOptional({ description: 'Page size (1-100).', default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  /** Only messages with `seq` lower than this: pass the previous page's `nextCursor` to load older messages. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  before?: number;

}

export class UpdateLastSeenDto {
  @ApiProperty(MESSAGE_ID_DOC)
  @MessageIdRule()
  messageId!: string;

  /** Required when using local header authentication; with bearer auth it must match the token user if supplied. */
  @ApiPropertyOptional({ example: BOB })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class MarkMessageReadDto {
  /** Required when using local header authentication; with bearer auth it must match the token user if supplied. */
  @ApiPropertyOptional({ example: BOB })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class EditMessageDto {
  /** @example "Hi Bob! (edited)" */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Message text cannot be empty' })
  @MaxLength(4000)
  text!: string;
}

// ---- Responses ----

export class MessageDto {
  @ApiProperty({ example: 'ie0nzQKdzzw3aEGpptPR' })
  id!: string;

  @ApiProperty({ example: CHAT_ID })
  chatId!: string;

  @ApiProperty({ example: ALICE })
  senderId!: string;

  /** null once the message is deleted. */
  @ApiProperty({ type: String, nullable: true, example: 'Hi Bob!' })
  text!: string | null;

  /** Position in the chat (1, 2, 3, ...). Messages are ordered by this. */
  @ApiProperty({ example: 1 })
  seq!: number;

  /** Firestore server timestamp. */
  @ApiProperty({ format: 'date-time', example: '2026-12-25T11:08:03.912Z' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  editedAt!: string | null;

  deleted!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  deletedAt!: string | null;

  /** Read receipts: userId → time the user first read the message. */
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string', format: 'date-time' },
    example: { [BOB]: '2026-12-25T11:08:04.556Z' },
  })
  readBy!: Record<string, string>;
}

export class MessagesPageDto {
  /** Oldest first within the page. */
  @ApiProperty({ type: [MessageDto] })
  messages!: MessageDto[];

  /** Pass as `?before=` to load older messages; null when there are none. */
  @ApiProperty({ type: Number, nullable: true, example: null })
  nextCursor!: number | null;
}

export class ReadReceiptResponseDto {
  @ApiProperty({ example: CHAT_ID })
  chatId!: string;

  @ApiProperty({ example: 'ie0nzQKdzzw3aEGpptPR' })
  messageId!: string;

  @ApiProperty({ example: BOB })
  userId!: string;

  /** First time this user read the message (the sender's own reads return the creation time). */
  @ApiProperty({ format: 'date-time', example: '2026-12-25T11:08:04.556Z' })
  readAt!: string;

  /** false if the read was already recorded (idempotent). */
  updated!: boolean;
}

export class LastSeenDto {
  @ApiProperty({ example: BOB })
  userId!: string;

  @ApiProperty({ example: 'ie0nzQKdzzw3aEGpptPR' })
  lastSeenMessageId!: string;

  @ApiProperty({ example: 1 })
  lastSeenSeq!: number;

  @ApiProperty({ format: 'date-time', example: '2026-12-25T11:08:05.120Z' })
  updatedAt!: string;
}

export class UpdateLastSeenResponseDto extends LastSeenDto {
  @ApiProperty({ example: CHAT_ID })
  chatId!: string;

  /** false if the pointer was already at a newer message (it never moves backwards). */
  updated!: boolean;
}

export class LastSeenListResponseDto {
  @ApiProperty({ example: CHAT_ID })
  chatId!: string;

  @ApiProperty({ type: [LastSeenDto] })
  members!: LastSeenDto[];
}
