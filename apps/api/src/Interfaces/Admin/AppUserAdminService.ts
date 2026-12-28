import type {
  AppUserAdminRecord,
  CreateAppUserInput,
  UpdateAppUserInput
} from '../../Dtos/AppUserAdminDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';

export interface AppUserAdminService {
  listUsers(pagination?: PaginationQueryParams): Promise<PaginatedResult<AppUserAdminRecord>>;
  createUser(input: CreateAppUserInput): Promise<AppUserAdminRecord>;
  updateUser(id: string, input: UpdateAppUserInput): Promise<AppUserAdminRecord>;
  deleteUser(id: string, actorUserId: string): Promise<{ deleted: boolean; message: string }>;
}
