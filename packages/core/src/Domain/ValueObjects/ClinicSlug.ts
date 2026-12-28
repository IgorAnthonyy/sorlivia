export class ClinicSlug {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static fromText(raw: string): ClinicSlug {
    const normalized = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return new ClinicSlug(normalized);
  }

  public static slugify(raw: string): string {
    return ClinicSlug.fromText(raw).value;
  }

  public toString(): string {
    return this.value;
  }
}
