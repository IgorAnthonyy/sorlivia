export interface MediaVaultPort {
  storeMedia(params: {
    clinicId: string;
    category: 'audio' | 'clinical';
    objectId: string;
    content: Buffer;
    mimeType: string;
  }): Promise<{ storageKey: string }>;

  createPresignedReadUrl(params: {
    storageKey: string;
    expiresInSeconds: number;
  }): Promise<{ url: string; expiresAtIso: string }>;

  deleteMedia(params: { storageKey: string }): Promise<void>;
}
