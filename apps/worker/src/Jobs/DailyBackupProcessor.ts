import type { Job } from 'bullmq';
import { runEncryptedDailyBackup } from '../Scripts/runDailyBackup.js';

export class DailyBackupProcessor {
  public async handle(_job: Job): Promise<void> {
    const result = await runEncryptedDailyBackup();
    console.log(
      `[DailyBackup] Backup pg_dump criptografado salvo no Cloudflare R2: ${result.objectKey} (${result.bytes} bytes)`
    );
  }
}
