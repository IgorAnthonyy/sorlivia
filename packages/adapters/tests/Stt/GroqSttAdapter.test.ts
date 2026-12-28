import { describe, expect, it, vi } from 'vitest';
import { GroqSttAdapter } from '../../src/Stt/GroqSttAdapter.js';

describe('GroqSttAdapter', () => {
  it('transcreve áudio usando Groq Whisper Large v3 Turbo como primário', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Quero agendar avaliação com o doutor Carlos' })
    });

    const adapter = new GroqSttAdapter({
      groqApiKey: 'gsk-test',
      openAiApiKey: 'sk-test',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await adapter.transcribeAudio({
      clinicId: 'clinic-1',
      audioBuffer: Buffer.from('fake-audio'),
      mimeType: 'audio/webm'
    });

    expect(result.provider).toBe('groq-whisper-v3-turbo');
    expect(result.transcript).toBe('Quero agendar avaliação com o doutor Carlos');
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    expect(String(fakeFetch.mock.calls[0][0])).toContain('api.groq.com');
  });

  it('aciona fallback OpenAI automaticamente quando Groq falha', async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        text: async () => 'Groq overloaded'
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: 'Transcrição via fallback OpenAI' })
      });

    const adapter = new GroqSttAdapter({
      groqApiKey: 'gsk-test',
      openAiApiKey: 'sk-test',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await adapter.transcribeAudio({
      clinicId: 'clinic-1',
      audioBuffer: Buffer.from('fake-audio'),
      mimeType: 'audio/ogg'
    });

    expect(result.provider).toBe('openai-gpt-transcribe');
    expect(result.transcript).toBe('Transcrição via fallback OpenAI');
    expect(fakeFetch).toHaveBeenCalledTimes(2);
    expect(String(fakeFetch.mock.calls[1][0])).toContain('api.openai.com');
  });
});
