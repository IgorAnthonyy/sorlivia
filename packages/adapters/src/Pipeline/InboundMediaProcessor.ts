import type { MediaVaultPort, SttPort } from '@sorlivia/core';

export interface ProcessInboundMediaInput {
  clinicId: string;
  wamid: string;
  kind: 'text' | 'audio' | 'image' | 'document';
  text?: string;
  mediaBuffer?: Buffer;
  mediaMimeType?: string;
}

export interface ProcessInboundMediaOutput {
  effectiveText: string;
  mediaStorageKey?: string;
  transcript?: string;
}

export class InboundMediaProcessor {
  constructor(
    private readonly mediaVault: MediaVaultPort,
    private readonly stt: SttPort
  ) {}

  public async process(input: ProcessInboundMediaInput): Promise<ProcessInboundMediaOutput> {
    let mediaStorageKey: string | undefined;
    let transcript: string | undefined;
    let effectiveText = (input.text ?? '').trim();

    if (input.kind === 'audio' && input.mediaBuffer && input.mediaBuffer.length > 0) {
      const mimeType = input.mediaMimeType ?? 'audio/webm';
      try {
        const stored = await this.mediaVault.storeMedia({
          clinicId: input.clinicId,
          category: 'audio',
          objectId: `${input.wamid}.audio`,
          content: input.mediaBuffer,
          mimeType
        });
        mediaStorageKey = stored.storageKey;
      } catch {
        mediaStorageKey = undefined;
      }

      const sttResult = await this.stt.transcribeAudio({
        clinicId: input.clinicId,
        audioBuffer: input.mediaBuffer,
        mimeType,
        language: 'pt'
      });
      transcript = sttResult.transcript;
      effectiveText = transcript || '[Áudio sem fala identificável]';
    } else if ((input.kind === 'image' || input.kind === 'document') && input.mediaBuffer) {
      const mimeType = input.mediaMimeType ?? 'image/jpeg';
      try {
        const stored = await this.mediaVault.storeMedia({
          clinicId: input.clinicId,
          category: 'clinical',
          objectId: `${input.wamid}.bin`,
          content: input.mediaBuffer,
          mimeType
        });
        mediaStorageKey = stored.storageKey;
      } catch {
        mediaStorageKey = undefined;
      }
      effectiveText =
        effectiveText || '[Imagem/exame clínico enviado pelo paciente — armazenado no cofre privado]';
    }

    return { effectiveText, mediaStorageKey, transcript };
  }
}
