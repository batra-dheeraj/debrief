import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../env.js";

let client: S3Client | undefined;

function s3() {
  const e = env();
  client ??= new S3Client({
    region: e.S3_REGION,
    endpoint: e.S3_ENDPOINT,
    forcePathStyle: e.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
    // Otherwise the SDK signs a CRC32 of an *empty* body into presigned PUT URLs,
    // and the real upload from the extension fails with BadDigest.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

export function recordingKey(userId: string, meetingId: string, ext: string) {
  return `${recordingFolder(userId)}${meetingId}.${ext}`;
}

/** Ends in a slash, so one user's id can't match the start of another's. */
const recordingFolder = (userId: string) => `recordings/${userId}/`;

export async function presignUpload(key: string, contentType: string, expiresIn = 3600) {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: env().S3_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn },
  );
}

export async function presignDownload(key: string, expiresIn = 3600) {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: env().S3_BUCKET, Key: key }), {
    expiresIn,
  });
}

export async function headObject(key: string) {
  try {
    const res = await s3().send(new HeadObjectCommand({ Bucket: env().S3_BUCKET, Key: key }));
    return { size: res.ContentLength ?? 0, contentType: res.ContentType };
  } catch {
    return null;
  }
}

/** Streams the object body; used to forward audio to AssemblyAI without buffering it all. */
export async function getObjectStream(key: string): Promise<ReadableStream<Uint8Array>> {
  const res = await s3().send(new GetObjectCommand({ Bucket: env().S3_BUCKET, Key: key }));
  if (!res.Body) throw new Error(`Empty object body for ${key}`);
  return res.Body.transformToWebStream() as ReadableStream<Uint8Array>;
}

/** The last `bytes` bytes of an object. */
export async function getObjectEnd(key: string, size: number, bytes: number): Promise<Uint8Array> {
  const Range = `bytes=${Math.max(0, size - bytes)}-`;
  const res = await s3().send(new GetObjectCommand({ Bucket: env().S3_BUCKET, Key: key, Range }));
  if (!res.Body) throw new Error(`Empty object body for ${key}`);
  return res.Body.transformToByteArray();
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: env().S3_BUCKET, Key: key }));
}

/** Deletes every recording of one user, including files no meeting points to any more. */
export async function deleteRecordingsOf(userId: string) {
  let next: string | undefined;
  do {
    const page = await s3().send(
      new ListObjectsV2Command({
        Bucket: env().S3_BUCKET,
        Prefix: recordingFolder(userId),
        ContinuationToken: next,
      }),
    );
    for (const { Key } of page.Contents ?? []) if (Key) await deleteObject(Key);
    next = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (next);
}

/** Creates the recordings bucket if it doesn't exist (handy for local S3 like SeaweedFS). */
export async function ensureBucket() {
  const Bucket = env().S3_BUCKET;
  try {
    await s3().send(new HeadBucketCommand({ Bucket }));
  } catch {
    await s3().send(new CreateBucketCommand({ Bucket }));
    console.log(`[storage] created bucket ${Bucket}`);
  }
}
