import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  MAX_MEDIA_BYTES,
  detectImageFormat,
  readUploadedImage,
  saveUploadedImage,
} from "../../server/media";

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_HEADER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const GIF_HEADER = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00", "binary");
const WEBP_HEADER = Buffer.from("RIFF\x12\x00\x00\x00WEBP", "ascii");

let tempUploadDir = "";
const prevUploadDir = process.env.UPLOAD_DIR;

test.before(async () => {
  tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), "media-unit-"));
  process.env.UPLOAD_DIR = tempUploadDir;
});

test.after(async () => {
  if (prevUploadDir === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = prevUploadDir;
  if (tempUploadDir) {
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  }
});

test("detectImageFormat identifies PNG, JPEG, GIF, and WebP magic bytes", () => {
  assert.deepEqual(detectImageFormat(PNG_HEADER), {
    ext: "png",
    mime: "image/png",
  });
  assert.deepEqual(detectImageFormat(JPEG_HEADER), {
    ext: "jpg",
    mime: "image/jpeg",
  });
  assert.deepEqual(detectImageFormat(GIF_HEADER), {
    ext: "gif",
    mime: "image/gif",
  });
  assert.deepEqual(detectImageFormat(WEBP_HEADER), {
    ext: "webp",
    mime: "image/webp",
  });
});

test("detectImageFormat rejects SVG and plain text payloads", () => {
  assert.equal(
    detectImageFormat(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")),
    null,
  );
  assert.equal(detectImageFormat(Buffer.from("not-a-real-png-file")), null);
});

test("saveUploadedImage persists valid image and readUploadedImage reads exact bytes", async () => {
  const payload = Buffer.concat([PNG_HEADER, Buffer.from("pixel-data")]);
  const saved = await saveUploadedImage(payload);
  assert.match(
    saved.url,
    /^\/api\/media\/\d{6}\/[0-9a-f-]{36}\.png$/,
  );
  assert.equal(saved.mime, "image/png");
  assert.equal(saved.size, payload.length);

  const [, , , ym, filename] = saved.url.split("/");
  const readBack = await readUploadedImage(ym, filename);
  assert.ok(readBack);
  assert.equal(readBack.mime, "image/png");
  assert.deepEqual(readBack.buffer, payload);
});

test("saveUploadedImage rejects empty, oversized, and SVG buffers", async () => {
  await assert.rejects(() => saveUploadedImage(Buffer.alloc(0)), /不能为空/);
  await assert.rejects(
    () => saveUploadedImage(Buffer.alloc(MAX_MEDIA_BYTES + 1)),
    /不能超过 5 MB/,
  );
  await assert.rejects(
    () => saveUploadedImage(Buffer.from("<svg><script>alert(1)</script></svg>")),
    /仅支持 PNG/,
  );
});

test("readUploadedImage blocks path traversal and non-UUID filenames", async () => {
  assert.equal(await readUploadedImage("202611", "../../etc/passwd"), null);
  assert.equal(await readUploadedImage("../etc", "passwd.png"), null);
  assert.equal(await readUploadedImage("202611", "not-a-uuid.png"), null);
  assert.equal(
    await readUploadedImage(
      "202611",
      "12345678-1234-1234-1234-1234567890ab.svg",
    ),
    null,
  );
});
