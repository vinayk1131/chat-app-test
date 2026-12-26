import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../auth/auth.decorators.js';
import { forbidden } from '../common/exceptions.js';
import { ApiSuccessResponse } from '../common/api-success.decorator.js';
import { UserParamsDto, UserResponseDto } from './dto/users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Get your account profile' })
  @ApiSuccessResponse({ type: UserResponseDto })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param() { userId }: UserParamsDto,
  ): Promise<UserResponseDto> {
    if (user.id !== userId) throw forbidden('You can only view your own profile');
    const { id, email, displayName, createdAt } = await this.users.getById(userId);
    return {
      id,
      email,
      displayName,
      createdAt,
    };
  }
}
