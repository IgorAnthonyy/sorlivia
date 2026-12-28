import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import type {
  CreateProfessionalInput,
  ProfessionalAdminRecord,
  UpdateProfessionalInput
} from '../../Dtos/ProfessionalAdminDto.js';

export interface ProfessionalAdminService {
  listProfessionals(
    clinicId: string,
    publicBaseUrl: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ProfessionalAdminRecord>>;
  createProfessional(
    clinicId: string,
    input: CreateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord>;
  updateProfessional(
    id: string,
    input: UpdateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord>;
  deleteProfessional(
    id: string
  ): Promise<{ deleted: boolean; deactivated: boolean; message: string }>;
  rotateProfessionalIcsToken(
    id: string,
    publicBaseUrl: string
  ): Promise<{ id: string; calendarToken: string; icsUrl: string }>;
  getProfessionalClinicId(id: string): Promise<string | null>;
}
