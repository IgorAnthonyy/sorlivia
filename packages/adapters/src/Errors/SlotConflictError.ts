import { AppError } from '@sorlivia/core';

export class SlotConflictError extends AppError {
  constructor(message = 'O horário selecionado não está mais disponível ou a pré-reserva expirou.') {
    super(message, 409, 'SLOT_CONFLICT');
  }
}
