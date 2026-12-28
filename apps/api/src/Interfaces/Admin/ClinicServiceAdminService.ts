import type {
  ClinicServiceRecord,
  CreateClinicServiceInput,
  UpdateClinicServiceInput
} from '../../Dtos/ClinicServiceDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';

export interface ClinicServiceAdminService {
  listServices(
    clinicId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicServiceRecord>>;
  createService(clinicId: string, input: CreateClinicServiceInput): Promise<ClinicServiceRecord>;
  updateService(id: string, input: UpdateClinicServiceInput): Promise<ClinicServiceRecord>;
  deleteService(id: string): Promise<{ deleted: boolean; message: string }>;
  getServiceClinicId(id: string): Promise<string | null>;
}
