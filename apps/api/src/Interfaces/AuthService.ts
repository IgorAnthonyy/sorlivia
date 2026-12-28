import type { AuthUserRecord } from '../Dtos/AuthUserDto.js';

export interface AuthService {
  authenticate(email: string, password: string): Promise<AuthUserRecord | null>;
  getUserById(userId: string): Promise<AuthUserRecord | null>;
}
