import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import type {
  CreateScheduleBlockInput,
  ScheduleBlockRecord
} from '../../Dtos/ScheduleBlockDto.js';

export interface ScheduleBlockAdminService {
  listScheduleBlocks(
    clinicId: string,
    professionalId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ScheduleBlockRecord>>;
  createScheduleBlock(
    clinicId: string,
    input: CreateScheduleBlockInput
  ): Promise<ScheduleBlockRecord[]>;
  deleteScheduleBlock(blockId: string): Promise<{ deleted: boolean }>;
  getScheduleBlockClinicId(id: string): Promise<string | null>;
}
