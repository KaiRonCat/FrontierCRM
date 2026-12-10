import "dotenv/config";

import {
  mkdir,
  writeFile,
  readFile,
  unlink,
  stat,
} from "node:fs/promises";

import {
  resolve,
  dirname,
  sep,
} from "node:path";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

// ========================================
// 保存先設定
// ========================================

const STORAGE_ROOT = resolve(
  process.env.FILE_STORAGE_ROOT || "/app/storage"
);

export type StorageType =
  | "files"
  | "thumbnails";

// ========================================
// ストレージ共通インターフェース
// ========================================

export interface FileStorage {
  save(
    type: StorageType,
    key: string,
    data: Buffer
  ): Promise<void>;

  read(
    type: StorageType,
    key: string
  ): Promise<Buffer>;

  remove(
    type: StorageType,
    key: string
  ): Promise<void>;

  exists(
    type: StorageType,
    key: string
  ): Promise<boolean>;
}

// ========================================
// Ubuntuローカルストレージ
// ========================================

class LocalFileStorage implements FileStorage {
  private getPath(
    type: StorageType,
    key: string
  ): string {
    const root = resolve(STORAGE_ROOT, type);

    if (
      !/^[1-9]\d{0,18}\/[a-f0-9-]{36}(?:\.[a-z0-9]{1,10})?$/.test(key)
    ) {
      throw new Error("Invalid storage key.");
    }

    const target = resolve(root, key);

    if (!target.startsWith(root + sep)) {
      throw new Error("Invalid storage path.");
    }

    return target;
  }

  async save(
    type: StorageType,
    key: string,
    data: Buffer
  ): Promise<void> {
    const target = this.getPath(type, key);

    await mkdir(dirname(target), {
      recursive: true,
    });

    await writeFile(target, data, {
      flag: "wx",
    });
  }

  async read(
    type: StorageType,
    key: string
  ): Promise<Buffer> {
    return readFile(
      this.getPath(type, key)
    );
  }

  async remove(
    type: StorageType,
    key: string
  ): Promise<void> {
    try {
      await unlink(
        this.getPath(type, key)
      );
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "ENOENT"
      ) {
        throw error;
      }
    }
  }

  async exists(
    type: StorageType,
    key: string
  ): Promise<boolean> {
    try {
      const result = await stat(
        this.getPath(type, key)
      );

      return result.isFile();
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        return false;
      }

      throw error;
    }
  }
}

// ========================================
// 保存キー生成
// ========================================

export function createStorageKeys(
  companyId: string,
  fileName: string
): {
  storageKey: string;
  thumbnailKey: string;
} {
  if (!/^[1-9]\d{0,18}$/.test(companyId)) {
    throw new Error("Invalid company ID.");
  }

  const uuid = randomUUID();

  const extension =
    fileName.match(/\.([a-zA-Z0-9]{1,10})$/)?.[1]
      ?.toLowerCase() || "";

  const storageKey =
    `${companyId}/${uuid}` +
    (extension ? `.${extension}` : "");

  const thumbnailKey =
    `${companyId}/${uuid}.webp`;

  return {
    storageKey,
    thumbnailKey,
  };
}

// ========================================
// 画像サムネイル生成
// ========================================

export async function createImageThumbnail(
  data: Buffer
): Promise<Buffer> {
  return sharp(data, {
    limitInputPixels: 40000000,
  })
    .rotate()
    .resize({
      width: 320,
      height: 320,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({
      quality: 80,
    })
    .toBuffer();
}

// ========================================
// 回転対応画像形式
// ========================================

export function canRotateImage(
  mimeType: string | null
): boolean {
  return [
    "image/jpeg",
    "image/png",
    "image/webp",
  ].includes(mimeType ?? "");
}

// ========================================
// 画像回転
// ========================================

export async function rotateImage(
  data: Buffer,
  mimeType: string
): Promise<Buffer> {
  if (!canRotateImage(mimeType)) {
    throw new Error(
      "この画像形式は回転できません。"
    );
  }

  const metadata = await sharp(data, {
    limitInputPixels: 40000000,
  }).metadata();

  if ((metadata.pages ?? 1) > 1) {
    throw new Error(
      "アニメーション画像は回転できません。"
    );
  }

  const expectedFormat =
    mimeType === "image/jpeg"
      ? "jpeg"
      : mimeType === "image/png"
        ? "png"
        : "webp";

  if (metadata.format !== expectedFormat) {
    throw new Error(
      "画像形式が一致しません。"
    );
  }

  // EXIFの向きを先に補正する
  const normalized = await sharp(data, {
    limitInputPixels: 40000000,
  })
    .rotate()
    .png()
    .toBuffer();

  // 右方向へ90度回転
  const image = sharp(normalized, {
    limitInputPixels: 40000000,
  }).rotate(90);

  switch (mimeType) {
    case "image/jpeg":
      return image
        .jpeg({
          quality: 95,
        })
        .toBuffer();

    case "image/png":
      return image
        .png()
        .toBuffer();

    case "image/webp":
      return image
        .webp({
          lossless: true,
        })
        .toBuffer();

    default:
      throw new Error(
        "この画像形式は回転できません。"
      );
  }
}

// ========================================
// 使用するストレージ
// ========================================

export const fileStorage: FileStorage =
  new LocalFileStorage();
  