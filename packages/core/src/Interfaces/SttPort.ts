export interface SttPort {
  transcribeAudio(params: {
    clinicId: string;
    audioBuffer: Buffer;
    mimeType: string;
    language?: string;
  }): Promise<{
    transcript: string;
    durationSeconds?: number;
    provider: 'groq-whisper-v3-turbo' | 'openai-gpt-transcribe';
    confidence?: number;
  }>;
}
