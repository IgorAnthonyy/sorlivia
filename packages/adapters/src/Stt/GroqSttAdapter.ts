import type { SttPort } from '@sorlivia/core';

export interface GroqSttConfig {
  groqApiKey?: string;
  groqModel?: string;
  openAiApiKey?: string;
  openAiFallbackModel?: string;
  fetchFn?: typeof fetch;
}

export class GroqSttAdapter implements SttPort {
  private readonly groqApiKey?: string;
  private readonly groqModel: string;
  private readonly openAiApiKey?: string;
  private readonly openAiFallbackModel: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: GroqSttConfig) {
    this.groqApiKey = config.groqApiKey;
    this.groqModel = config.groqModel ?? 'whisper-large-v3-turbo';
    this.openAiApiKey = config.openAiApiKey;
    this.openAiFallbackModel = config.openAiFallbackModel ?? 'gpt-4o-mini-transcribe';
    this.fetchFn = config.fetchFn ?? fetch;
  }

  public async transcribeAudio(params: {
    clinicId: string;
    audioBuffer: Buffer;
    mimeType: string;
    language?: string;
  }): Promise<{
    transcript: string;
    durationSeconds?: number;
    provider: 'groq-whisper-v3-turbo' | 'openai-gpt-transcribe';
    confidence?: number;
  }> {
    const language = params.language ?? 'pt';
    const extension = this.extensionFromMime(params.mimeType);

    if (this.groqApiKey) {
      try {
        const text = await this.callTranscriptionApi({
          url: 'https://api.groq.com/openai/v1/audio/transcriptions',
          apiKey: this.groqApiKey,
          model: this.groqModel,
          audioBuffer: params.audioBuffer,
          mimeType: params.mimeType,
          filename: `audio.${extension}`,
          language
        });
        return {
          transcript: text,
          provider: 'groq-whisper-v3-turbo'
        };
      } catch (groqError) {
        if (!this.openAiApiKey) {
          throw groqError;
        }
      }
    }

    if (this.openAiApiKey) {
      const text = await this.callTranscriptionApi({
        url: 'https://api.openai.com/v1/audio/transcriptions',
        apiKey: this.openAiApiKey,
        model: this.openAiFallbackModel,
        audioBuffer: params.audioBuffer,
        mimeType: params.mimeType,
        filename: `audio.${extension}`,
        language
      });
      return {
        transcript: text,
        provider: 'openai-gpt-transcribe'
      };
    }

    throw new Error(
      'Nenhuma chave de STT configurada (GROQ_API_KEY ou OPENAI_API_KEY) para transcrever áudio.'
    );
  }

  private async callTranscriptionApi(params: {
    url: string;
    apiKey: string;
    model: string;
    audioBuffer: Buffer;
    mimeType: string;
    filename: string;
    language: string;
  }): Promise<string> {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(params.audioBuffer)], { type: params.mimeType });
    formData.append('file', blob, params.filename);
    formData.append('model', params.model);
    formData.append('language', params.language);

    const response = await this.fetchFn(params.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`
      },
      body: formData
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Falha na transcrição STT (${response.status}): ${body.slice(0, 200)}`);
    }

    const data = (await response.json()) as { text?: string };
    return (data.text ?? '').trim();
  }

  private extensionFromMime(mimeType: string): string {
    if (mimeType.includes('ogg')) return 'ogg';
    if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
    if (mimeType.includes('wav')) return 'wav';
    if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
    return 'webm';
  }
}
