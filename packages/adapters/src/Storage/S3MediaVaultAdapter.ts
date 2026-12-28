import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { MediaVaultPort } from '@sorlivia/core';

export interface S3MediaVaultConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle?: boolean;
  s3Client?: S3Client;
}

export class S3MediaVaultAdapter implements MediaVaultPort {
  private readonly client: S3Client;
  private readonly bucket: string;
  private bucketEnsured = false;

  constructor(config: S3MediaVaultConfig) {
    this.bucket = config.bucket;
    this.client =
      config.s3Client ??
      new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle ?? true,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey
        }
      });
  }

  public async storeMedia(params: {
    clinicId: string;
    category: 'audio' | 'clinical';
    objectId: string;
    content: Buffer;
    mimeType: string;
  }): Promise<{ storageKey: string }> {
    await this.ensureBucketExists();
    const storageKey = `${params.category}/${params.clinicId}/${params.objectId}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: params.content,
        ContentType: params.mimeType
      })
    );

    return { storageKey };
  }

  public async createPresignedReadUrl(params: {
    storageKey: string;
    expiresInSeconds: number;
  }): Promise<{ url: string; expiresAtIso: string }> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.storageKey
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: params.expiresInSeconds
    });
    const expiresAtIso = new Date(Date.now() + params.expiresInSeconds * 1000).toISOString();
    return { url, expiresAtIso };
  }

  public async deleteMedia(params: { storageKey: string }): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: params.storageKey
      })
    );
  }

  private async ensureBucketExists(): Promise<void> {
    if (this.bucketEnsured) {
      return;
    }
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketEnsured = true;
    } catch (error) {
      const err = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
      const code = err?.name ?? err?.Code ?? '';
      const status = err?.$metadata?.httpStatusCode;
      if (status === 404 || code === 'NotFound' || code === 'NoSuchBucket' || !status) {
        try {
          await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        } catch (createError) {
          const cErr = createError as {
            name?: string;
            Code?: string;
            $metadata?: { httpStatusCode?: number };
          };
          const cCode = cErr?.name ?? cErr?.Code ?? '';
          const cStatus = cErr?.$metadata?.httpStatusCode;
          if (
            cStatus !== 409 &&
            cCode !== 'BucketAlreadyOwnedByYou' &&
            cCode !== 'BucketAlreadyExists'
          ) {
            throw createError;
          }
        }
      }
      this.bucketEnsured = true;
    }
  }
}
