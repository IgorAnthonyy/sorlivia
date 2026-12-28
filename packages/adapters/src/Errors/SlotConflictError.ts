export class SlotConflictError extends Error {
  public readonly code = 'SLOT_CONFLICT';

  constructor(message = 'O horário selecionado não está mais disponível ou a pré-reserva expirou.') {
    super(message);
    this.name = 'SlotConflictError';
  }
}
