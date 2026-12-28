const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export class TimeHHMM {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static isValid(raw: string): boolean {
    return TIME_HHMM_REGEX.test(raw.trim());
  }

  public static parse(raw: string): TimeHHMM | null {
    const trimmed = raw.trim();
    if (!TimeHHMM.isValid(trimmed)) {
      return null;
    }
    return new TimeHHMM(trimmed.slice(0, 5));
  }

  public toMinutes(): number {
    const [h, m] = this.value.split(':').map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  }

  public toString(): string {
    return this.value;
  }
}
