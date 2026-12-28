import { AppError } from '@sorlivia/core';

export class AdminError extends AppError {
  constructor(message: string, statusCode = 400, code = 'ADMIN_ERROR') {
    super(message, statusCode, code);
  }
}
