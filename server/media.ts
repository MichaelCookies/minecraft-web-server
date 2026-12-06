import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { HttpError } from "./errors";

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

export type DetectedImage = {
  ext: "png" | "jpg" | "gif" | "webp";
  mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
};

const MONTH_DIR_RE = /^\d{6}$/;
const MEDIA_FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif|webp)$/;

const EXT_TO_MIME: Record<string, DetectedImage["mime"]> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

/** 解析上传目录路径，未设 UPLOAD_DIR 时默认 .local/uploads。 */
export function resolveUploadDir(): string {
  const custom = process.env.UPLOAD_DIR?.trim();
  return custom ? path.resolve(custom) : path.resolve(".local/uploads");
}

/**
 * 通过文件头魔数严格识别安全位图格式（PNG / JPEG / GIF / WebP），
 * 拒绝 SVG 及任意非白名单字节流。
 */
export function detectImageFormat(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // GIF87a / GIF89a: 47 49 46 38 (37|39) 61
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: "gif", mime: "image/gif" };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

/**
 * 校验并持久化上传图片到 <uploadDir>/<YYYYMM>/<uuid>.<ext>。
 */
export async function saveUploadedImage(buf: Buffer): Promise<{
  url: string;
  mime: string;
  size: number;
}> {
  if (buf.length === 0) {
    throw new HttpError(400, "上传图片不能为空");
  }
  if (buf.length > MAX_MEDIA_BYTES) {
    throw new HttpError(413, "图片大小不能超过 5 MB");
  }
  const detected = detectImageFormat(buf);
  if (!detected) {
    throw new HttpError(415, "仅支持 PNG、JPEG、GIF 或 WebP 位图格式");
  }

  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const filename = `${crypto.randomUUID()}.${detected.ext}`;
  const uploadDir = resolveUploadDir();
  const monthDir = path.join(uploadDir, ym);
  await fs.mkdir(monthDir, { recursive: true });

  const target = path.join(monthDir, filename);
  const temp = path.join(monthDir, `.tmp-${crypto.randomUUID()}`);
  await fs.writeFile(temp, buf);
  await fs.rename(temp, target);

  return {
    url: `/api/media/${ym}/${filename}`,
    mime: detected.mime,
    size: buf.length,
  };
}

/**
 * 安全读取已上传图片，严格校验年月目录与 UUID 文件名防止路径穿越。
 */
export async function readUploadedImage(
  ym: string,
  filename: string,
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!MONTH_DIR_RE.test(ym)) return null;
  const match = MEDIA_FILE_RE.exec(filename);
  if (!match) return null;

  const uploadDir = resolveUploadDir();
  const candidate = path.resolve(uploadDir, ym, filename);
  if (!candidate.startsWith(uploadDir + path.sep)) return null;

  try {
    const stat = await fs.stat(candidate);
    if (!stat.isFile()) return null;
    const buffer = await fs.readFile(candidate);
    return {
      buffer,
      mime: EXT_TO_MIME[match[1]],
    };
  } catch {
    return null;
  }
}
