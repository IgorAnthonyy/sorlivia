export class ClinicNotFoundError extends Error {
  public readonly statusCode = 404;

  constructor(message = 'Clínica não encontrada.') {
    super(message);
    this.name = 'ClinicNotFoundError';
  }
}
