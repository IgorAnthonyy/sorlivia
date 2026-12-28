export interface AppointmentJobSchedulerPort {
  scheduleHoldExpiration(params: {
    clinicId: string;
    appointmentId: string;
    delayMs: number;
  }): Promise<void>;

  cancelHoldExpiration(appointmentId: string): Promise<void>;

  scheduleAppointmentReminders(params: {
    clinicId: string;
    appointmentId: string;
    startsAtIso: string;
  }): Promise<void>;

  cancelAppointmentReminders(appointmentId: string): Promise<void>;
}
