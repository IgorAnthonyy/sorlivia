import { AppError } from '@sorlivia/core';

export class PanelError extends AppError {
  constructor(message: string, statusCode = 400, code = 'PANEL_ERROR') {
    super(message, statusCode, code);
  }
}
