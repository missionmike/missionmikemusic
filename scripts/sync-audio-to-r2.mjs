/**
 * Sync the local `audio/` folder to a Cloudflare R2 bucket over the S3 API.
 *
 * Compares local `.mp3` and `.wav` files with remote object keys and sizes,
 * uploads files that are new or whose size changed, and optionally deletes
 * remote objects that no longer exist locally.
 *
 * Requires `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`.
 * `R2_BUCKET` defaults to `missionmikemusic`.
 *
 * @module scripts/sync-audio-to-r2
 */

import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

/** Absolute path to the repository root. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Local directory whose audio files are mirrored to R2. */
const AUDIO_DIR = path.join(ROOT, "audio");
/** Bucket used when `R2_BUCKET` is unset. */
const DEFAULT_BUCKET = "missionmikemusic";
/** Maximum number of files uploaded at the same time. */
const CONCURRENCY = 6;
/** File extensions that are treated as audio and uploaded. */
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav"]);
/** MIME types sent as `Content-Type` for each supported extension. */
const CONTENT_TYPES = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const force = args.has("--force");
const deleteExtraneous = args.has("--delete");

if (args.has("--help") || args.has("-h")) {
  console.log(`Sync the local audio folder to the Cloudflare R2 bucket.

Usage:
  npm run sync:audio
  npm run sync:audio -- --dry-run
  npm run sync:audio -- --force
  npm run sync:audio -- --delete

Options:
  --dry-run  Show what would change without uploading or deleting
  --force    Upload every file, even when the remote size already matches
  --delete   Remove remote objects that are no longer in audio/
`);
  process.exit(0);
}

const unknownArgs = [...args].filter(
  (arg) => !["--dry-run", "--force", "--delete"].includes(arg),
);
if (unknownArgs.length > 0) {
  console.error(`Unknown option: ${unknownArgs.join(", ")}`);
  process.exit(1);
}

/**
 * A local audio file that can be uploaded to R2.
 *
 * @typedef {object} LocalAudioFile
 * @property {string} absolutePath Absolute path on disk.
 * @property {string} key Object key, using `/` separators.
 * @property {number} size File size in bytes.
 * @property {string} contentType MIME type for the upload.
 */

/**
 * Remote object metadata keyed by object key.
 *
 * @typedef {object} RemoteObject
 * @property {number} size Object size in bytes.
 */

/**
 * Read a required environment variable, trimmed of surrounding whitespace.
 *
 * @param {string} name Environment variable name.
 * @returns {string} The non-empty value.
 * @throws {Error} If the variable is missing or blank.
 */
function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env and fill in your R2 credentials.`,
    );
  }
  return value;
}

/**
 * Format a byte count for log output.
 *
 * @param {number} bytes Size in bytes.
 * @returns {string} Human-readable size, such as `1.2 MB`.
 */
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Convert a filesystem-relative path into an R2 object key.
 *
 * @param {string} relativePath Path relative to `audio/`.
 * @returns {string} Object key with `/` separators.
 */
function toObjectKey(relativePath) {
  return relativePath.split(path.sep).join("/");
}

/**
 * Recursively collect supported audio files under a directory.
 *
 * Hidden names (those starting with `.`) and non-audio files are skipped.
 *
 * @param {string} dir Absolute directory to walk.
 * @param {string} [prefix=""] Path prefix relative to `audio/`.
 * @returns {Promise<LocalAudioFile[]>} Files sorted by object key.
 */
async function collectLocalFiles(dir, prefix = "") {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;

    const relativePath = prefix ? path.join(prefix, entry.name) : entry.name;
    const absolutePath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await collectLocalFiles(absolutePath, relativePath)));
      continue;
    }

    if (!entry.isFile()) continue;

    const extension = path.extname(entry.name).toLowerCase();
    if (!AUDIO_EXTENSIONS.has(extension)) continue;

    const info = await stat(absolutePath);
    files.push({
      absolutePath,
      key: toObjectKey(relativePath),
      size: info.size,
      contentType: CONTENT_TYPES[extension],
    });
  }

  return files.sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * List every object currently stored in the bucket.
 *
 * Follows `ListObjectsV2` continuation tokens until the listing is complete.
 *
 * @param {S3Client} client S3-compatible client pointed at R2.
 * @param {string} bucket Bucket name.
 * @returns {Promise<Map<string, RemoteObject>>} Remote objects keyed by object key.
 */
async function listRemoteObjects(client, bucket) {
  const objects = new Map();
  let continuationToken;

  do {
    const response = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );

    for (const object of response.Contents ?? []) {
      if (!object.Key) continue;
      objects.set(object.Key, { size: object.Size ?? 0 });
    }

    continuationToken = response.IsTruncated
      ? response.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return objects;
}

/**
 * Run an async worker over items with a fixed concurrency limit.
 *
 * @template T
 * @param {T[]} items Items to process.
 * @param {number} concurrency Maximum number of workers in flight.
 * @param {(item: T, index: number) => Promise<void>} worker Work to run for each item.
 * @returns {Promise<void>} Resolves when every item has been processed.
 */
async function mapPool(items, concurrency, worker) {
  let nextIndex = 0;

  async function run() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      await worker(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
  );
}

/**
 * Upload one local file to R2 using a multipart-capable transfer.
 *
 * Incomplete multipart parts are discarded if the upload fails.
 *
 * @param {S3Client} client S3-compatible client pointed at R2.
 * @param {string} bucket Bucket name.
 * @param {LocalAudioFile} file Local file to upload.
 * @returns {Promise<void>}
 */
async function uploadFile(client, bucket, file) {
  const upload = new Upload({
    client,
    params: {
      Bucket: bucket,
      Key: file.key,
      Body: createReadStream(file.absolutePath),
      ContentType: file.contentType,
      CacheControl: "public, max-age=86400",
    },
    leavePartsOnError: false,
  });

  await upload.done();
}

/**
 * Delete remote objects in batches of up to 1,000 keys.
 *
 * @param {S3Client} client S3-compatible client pointed at R2.
 * @param {string} bucket Bucket name.
 * @param {string[]} keys Object keys to delete.
 * @returns {Promise<void>}
 */
async function deleteRemoteKeys(client, bucket, keys) {
  for (let index = 0; index < keys.length; index += 1000) {
    const chunk = keys.slice(index, index + 1000);
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    );
  }
}

/**
 * Compare local audio with the bucket and apply uploads and optional deletes.
 *
 * Files whose remote size already matches are skipped unless `--force` is set.
 * Remote-only objects are deleted only when `--delete` is set. `--dry-run`
 * prints the planned changes and returns without mutating the bucket.
 *
 * @returns {Promise<void>}
 * @throws {Error} If credentials are missing or `audio/` is not a directory.
 */
async function main() {
  const accountId = requiredEnv("R2_ACCOUNT_ID");
  const accessKeyId = requiredEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = requiredEnv("R2_SECRET_ACCESS_KEY");
  const bucket = process.env.R2_BUCKET?.trim() || DEFAULT_BUCKET;

  const audioStat = await stat(AUDIO_DIR).catch(() => null);
  if (!audioStat?.isDirectory()) {
    throw new Error(`Audio folder not found: ${AUDIO_DIR}`);
  }

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  const localFiles = await collectLocalFiles(AUDIO_DIR);
  const localBytes = localFiles.reduce((total, file) => total + file.size, 0);
  const remoteObjects = await listRemoteObjects(client, bucket);

  const toUpload = [];
  const unchanged = [];

  for (const file of localFiles) {
    const remote = remoteObjects.get(file.key);
    if (!force && remote && remote.size === file.size) {
      unchanged.push(file);
    } else {
      toUpload.push(file);
    }
  }

  const localKeys = new Set(localFiles.map((file) => file.key));
  const extraRemoteKeys = [...remoteObjects.keys()]
    .filter((key) => !localKeys.has(key))
    .sort((a, b) => a.localeCompare(b));

  console.log(
    `${dryRun ? "Dry run: " : ""}Syncing ${localFiles.length} files (${formatBytes(localBytes)}) from audio/ to r2://${bucket}`,
  );
  console.log(
    `Upload ${toUpload.length}, skip ${unchanged.length}, remote-only ${extraRemoteKeys.length}`,
  );

  if (dryRun) {
    for (const file of toUpload) {
      console.log(`upload  ${file.key} (${formatBytes(file.size)})`);
    }
    if (deleteExtraneous) {
      for (const key of extraRemoteKeys) {
        console.log(`delete  ${key}`);
      }
    } else if (extraRemoteKeys.length > 0) {
      console.log(
        `Leaving ${extraRemoteKeys.length} remote-only object(s). Re-run with --delete to remove them.`,
      );
    }
    return;
  }

  let uploaded = 0;
  let failed = 0;
  const failures = [];

  await mapPool(toUpload, CONCURRENCY, async (file) => {
    try {
      await uploadFile(client, bucket, file);
      uploaded += 1;
      console.log(
        `uploaded  ${uploaded}/${toUpload.length}  ${file.key} (${formatBytes(file.size)})`,
      );
    } catch (error) {
      failed += 1;
      failures.push({ key: file.key, error });
      console.error(`failed    ${file.key}: ${error.message}`);
    }
  });

  let deleted = 0;
  if (deleteExtraneous && extraRemoteKeys.length > 0) {
    await deleteRemoteKeys(client, bucket, extraRemoteKeys);
    deleted = extraRemoteKeys.length;
    for (const key of extraRemoteKeys) {
      console.log(`deleted   ${key}`);
    }
  } else if (extraRemoteKeys.length > 0) {
    console.log(
      `Left ${extraRemoteKeys.length} remote-only object(s) in the bucket. Re-run with --delete to remove them.`,
    );
  }

  console.log(
    `Done. uploaded ${uploaded}, skipped ${unchanged.length}, deleted ${deleted}, failed ${failed}`,
  );

  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
