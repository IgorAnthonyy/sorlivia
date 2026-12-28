import { AppError } from '@sorlivia/core';

export class ClinicNotFoundError extends AppError {
  constructor(message = 'Clínica não encontrada.') {
    super(message, 404, 'CLINIC_NOT_FOUND');
  }
}
