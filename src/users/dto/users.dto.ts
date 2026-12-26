import { IsUUID } from 'class-validator';

export class UserParamsDto {
  /** @example "badf0bb9-71f4-41ef-b2fb-88db0cf6b669" */
  @IsUUID()
  userId!: string;
}

// ---- Responses ----

export class UserResponseDto {
  /** @example "badf0bb9-71f4-41ef-b2fb-88db0cf6b669" */
  id!: string;

  email!: string | null;

  displayName!: string | null;

  createdAt!: Date;
}
