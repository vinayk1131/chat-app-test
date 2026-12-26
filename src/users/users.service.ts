import { Injectable } from '@nestjs/common';
import { notFound } from '../common/exceptions.js';
import type { User } from '../generated/prisma/client.js';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async getById(id: string): Promise<User> {
    const user = await this.users.findById(id);
    if (!user) throw notFound('User', id);
    return user;
  }

  /** Throws 404 naming every missing user. */
  async assertExist(ids: readonly string[]): Promise<void> {
    const missing = await this.users.findMissingIds([...new Set(ids)]);
    if (missing.length === 1) throw notFound('User', missing[0]);
    if (missing.length > 1) throw notFound(`Users ${missing.map((id) => `'${id}'`).join(', ')}`);
  }
}
