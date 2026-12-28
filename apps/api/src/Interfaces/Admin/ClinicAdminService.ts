import type {
  ClinicAdminRecord,
  CreateClinicInput,
  UpdateClinicInput
} from '../../Dtos/ClinicAdminDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';

export interface ClinicAdminService {
  listClinics(
    filterClinicId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicAdminRecord>>;
  createClinic(input: CreateClinicInput): Promise<ClinicAdminRecord>;
  updateClinic(id: string, input: UpdateClinicInput): Promise<ClinicAdminRecord>;
  deleteClinic(id: string): Promise<{ deleted: boolean; message: string }>;
}
