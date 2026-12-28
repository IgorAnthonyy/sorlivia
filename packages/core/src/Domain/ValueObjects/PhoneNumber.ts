export class PhoneNumber {
  public readonly digits: string;

  private constructor(digits: string) {
    this.digits = digits;
  }

  public static normalize(raw: string): string {
    return raw.replace(/\D/g, '');
  }

  public static fromRaw(raw: string): PhoneNumber {
    return new PhoneNumber(PhoneNumber.normalize(raw));
  }

  public toString(): string {
    return this.digits;
  }
}
