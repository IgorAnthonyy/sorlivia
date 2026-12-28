import type { S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { S3MediaVaultAdapter } from '../../src/Storage/S3MediaVaultAdapter.js';

describe('S3MediaVaultAdapter', () => {
  it('salva mídia clínica no prefixo segregado clinical/{clinicId}/{objectId}', async () => {
    const send = vi.fn().mockResolvedValue({});
    const fakeS3 = { send } as unknown as S3Client;

    const vault = new S3MediaVaultAdapter({
      endpoint: 'http://localhost:9000',
      region: 'us-east-1',
      accessKeyId: 'rustfsadmin',
      secretAccessKey: 'rustfsadmin',
      bucket: 'sorlivia-media-private',
      forcePathStyle: true,
      s3Client: fakeS3
    });

    const stored = await vault.storeMedia({
      clinicId: 'clinic-123',
      category: 'clinical',
      objectId: 'foto-1.jpg',
      content: Buffer.from('jpeg-bytes'),
      mimeType: 'image/jpeg'
    });

    expect(stored.storageKey).toBe('clinical/clinic-123/foto-1.jpg');
    expect(send).toHaveBeenCalled();
  });
});
