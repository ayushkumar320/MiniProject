import "server-only";
// File storage behind a tiny interface. Local disk now; swap `driver` for an
// S3-compatible implementation later without touching callers.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { prisma } from "@stc/db";
import { UserError } from "@/lib/action";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "text/plain": ".txt",
  "application/zip": ".zip",
  "application/x-zip-compressed": ".zip",
  "image/png": ".png",
  "image/jpeg": ".jpg",
};
export const ACCEPT_ATTR = ".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip,.png,.jpg,.jpeg";

interface StorageDriver {
  put(key: string, bytes: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
}

const root = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./uploads");
const localDriver: StorageDriver = {
  async put(key, bytes) {
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, key), bytes);
  },
  get: (key) => readFile(path.join(root, path.basename(key))),
};
// Vercel Blob (private store) for hosts without a persistent disk, e.g. Render's free tier.
const blobDriver: StorageDriver = {
  async put(key, bytes) {
    await put(`uploads/${key}`, bytes, { access: "private", addRandomSuffix: false });
  },
  async get(key) {
    const res = await get(`uploads/${path.basename(key)}`, { access: "private", useCache: false });
    if (!res || res.statusCode !== 200) throw new Error("Stored file not found");
    return Buffer.from(await new Response(res.stream).arrayBuffer());
  },
};
const driver = process.env.BLOB_READ_WRITE_TOKEN ? blobDriver : localDriver;

/** Validate and store an uploaded file; returns the StoredFile row. */
export async function storeUpload(file: File, uploadedById: string) {
  if (!file || file.size === 0) throw new UserError("Choose a file to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UserError("File is larger than 10 MB.");
  const ext = ALLOWED[file.type];
  const nameExt = path.extname(file.name).toLowerCase();
  const extOk = ext && (nameExt === ext || (ext === ".jpg" && nameExt === ".jpeg"));
  if (!extOk) throw new UserError("Unsupported file type. Use PDF, Word, PowerPoint, text, ZIP, PNG or JPG.");
  const storageKey = `${randomUUID()}${ext}`;
  await driver.put(storageKey, Buffer.from(await file.arrayBuffer()));
  return prisma.storedFile.create({
    data: {
      storageKey,
      originalName: path.basename(file.name).slice(0, 200),
      mimeType: file.type,
      sizeBytes: file.size,
      uploadedById,
    },
  });
}

export const readStored = (storageKey: string) => driver.get(storageKey);
