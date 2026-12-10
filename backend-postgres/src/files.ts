import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";

import { pool } from "./postgres-conn.js";
import { requireAuth } from "./admin-auth.js";

import {
  fileStorage,
  createStorageKeys,
  createImageThumbnail,
  canRotateImage,
  rotateImage,
} from "./file-storage.js";

const router = Router();

router.use(requireAuth);

// ========================================
// アップロード設定
// ========================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
    fields: 5,
    parts: 6,
  },
});

const FILE_COLUMNS = `
  id,
  company_id,
  name,
  mime_type,
  size,
  note,
  created_by,
  created_at,
  updated_at,
  (thumbnail_key IS NOT NULL) AS has_thumbnail
`;

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/tiff",
  "image/bmp",
]);

const PREVIEW_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

// ========================================
// 共通処理
// ========================================

function isValidId(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}

function normalizeFileName(
  value: string
): string {
  return value
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}

function decodeFileName(
  value: string
): string {
  if (
    Array.from(value).every(
      (character) =>
        character.charCodeAt(0) <= 255
    )
  ) {
    try {
      return new TextDecoder("utf-8", {
        fatal: true,
      }).decode(
        Buffer.from(value, "latin1")
      );
    } catch {
      return value;
    }
  }

  return value;
}

function encodeFileName(
  value: string
): string {
  return encodeURIComponent(value)
    .replace(
      /['()*]/g,
      (character) =>
        "%" +
        character.charCodeAt(0)
          .toString(16)
          .toUpperCase()
    );
}

async function companyExists(
  companyId: string
): Promise<boolean> {
  const result = await pool.query(
    `
    SELECT id
    FROM customer.companies
    WHERE id = $1
      AND deleted_at IS NULL
    `,
    [companyId]
  );

  return result.rows.length > 0;
}

async function getFile(
  companyId: string,
  fileId: string
) {
  const result = await pool.query(
    `
    SELECT f.*
    FROM customer.files f
    INNER JOIN customer.companies c
      ON c.id = f.company_id
    WHERE f.id = $1
      AND f.company_id = $2
      AND f.deleted_at IS NULL
      AND c.deleted_at IS NULL
    `,
    [fileId, companyId]
  );

  return result.rows[0] ?? null;
}

function sendError(
  res: Response,
  error: unknown
): void {
  console.error("File API error:", error);

  if (!res.headersSent) {
    res.status(500).json({
      error: "ファイル処理に失敗しました。",
    });
  }
}

// ========================================
// 保存ファイル整理
// ========================================

async function cleanupFiles(
  storageKey: string | null,
  thumbnailKey: string | null
): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (storageKey) {
    tasks.push(
      fileStorage.remove(
        "files",
        storageKey
      )
    );
  }

  if (thumbnailKey) {
    tasks.push(
      fileStorage.remove(
        "thumbnails",
        thumbnailKey
      )
    );
  }

  const results =
    await Promise.allSettled(tasks);

  for (const result of results) {
    if (result.status === "rejected") {
      console.error(
        "File cleanup error:",
        result.reason
      );
    }
  }
}

// ========================================
// 会社別ファイル一覧取得
// ========================================

router.get(
  "/:companyId",
  async (req: Request, res: Response) => {
    const companyId = req.params.companyId;

    if (!isValidId(companyId)) {
      res.status(400).json({
        error: "会社IDが正しくありません。",
      });
      return;
    }

    try {
      if (!(await companyExists(companyId))) {
        res.status(404).json({
          error: "会社が見つかりません。",
        });
        return;
      }

      const result = await pool.query(
        `
        SELECT ${FILE_COLUMNS}
        FROM customer.files
        WHERE company_id = $1
          AND deleted_at IS NULL
        ORDER BY created_at DESC, id DESC
        `,
        [companyId]
      );

      res.json({
        files: result.rows,
      });
    } catch (error) {
      sendError(res, error);
    }
  }
);

// ========================================
// ファイル登録
// ========================================

router.post(
  "/:companyId",
  upload.single("file"),
  async (req: Request, res: Response) => {
    const companyId = req.params.companyId;

    if (!isValidId(companyId)) {
      res.status(400).json({
        error: "会社IDが正しくありません。",
      });
      return;
    }

    const userId = String(
      res.locals.userId ?? ""
    );

    if (!isValidId(userId)) {
      res.status(401).json({
        error: "ログインが必要です。",
      });
      return;
    }

    const file = req.file;

    if (!file || file.size === 0) {
      res.status(400).json({
        error: "ファイルを選択してください。",
      });
      return;
    }

    const name = normalizeFileName(
      decodeFileName(file.originalname)
    );

    if (!name || name.length > 255) {
      res.status(400).json({
        error: "ファイル名が正しくありません。",
      });
      return;
    }

    const note =
      typeof req.body?.note === "string"
        ? req.body.note.trim()
        : null;

    const mimeType =
      /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(
        file.mimetype
      )
        ? file.mimetype.toLowerCase()
        : "application/octet-stream";

    const {
      storageKey,
      thumbnailKey,
    } = createStorageKeys(
      companyId,
      name
    );

    let originalSaved = false;
    let thumbnailSaved = false;
    let databaseSaved = false;

    try {
      if (!(await companyExists(companyId))) {
        res.status(404).json({
          error: "会社が見つかりません。",
        });
        return;
      }

      // 元ファイル保存
      await fileStorage.save(
        "files",
        storageKey,
        file.buffer
      );

      originalSaved = true;

      // 画像サムネイル生成
      if (IMAGE_TYPES.has(mimeType)) {
        try {
          const thumbnail =
            await createImageThumbnail(
              file.buffer
            );

          await fileStorage.save(
            "thumbnails",
            thumbnailKey,
            thumbnail
          );

          thumbnailSaved = true;
        } catch (error) {
          console.warn(
            "Thumbnail generation error:",
            error
          );
        }
      }

      // ファイル管理情報登録
      const result = await pool.query(
        `
        INSERT INTO customer.files (
          company_id,
          name,
          storage_key,
          thumbnail_key,
          mime_type,
          size,
          note,
          created_by
        )
        VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8
        )
        RETURNING ${FILE_COLUMNS}
        `,
        [
          companyId,
          name,
          storageKey,
          thumbnailSaved
            ? thumbnailKey
            : null,
          mimeType,
          file.size,
          note,
          userId,
        ]
      );

      databaseSaved = true;

      res.status(201).json({
        success: true,
        file: result.rows[0],
      });
    } catch (error) {
      if (!databaseSaved) {
        await cleanupFiles(
          originalSaved
            ? storageKey
            : null,
          thumbnailSaved
            ? thumbnailKey
            : null
        );
      }

      sendError(res, error);
    }
  }
);

// ========================================
// サムネイル取得
// ========================================

router.get(
  "/:companyId/:fileId/thumbnail",
  async (req: Request, res: Response) => {
    const {
      companyId,
      fileId,
    } = req.params;

    if (
      !isValidId(companyId) ||
      !isValidId(fileId)
    ) {
      res.status(400).json({
        error: "IDが正しくありません。",
      });
      return;
    }

    try {
      const file = await getFile(
        companyId,
        fileId
      );

      if (!file?.thumbnail_key) {
        res.status(404).json({
          error: "サムネイルがありません。",
        });
        return;
      }

      if (
        !(await fileStorage.exists(
          "thumbnails",
          file.thumbnail_key
        ))
      ) {
        res.status(404).json({
          error: "サムネイルが見つかりません。",
        });
        return;
      }

      const data = await fileStorage.read(
        "thumbnails",
        file.thumbnail_key
      );

      res.setHeader(
        "Content-Type",
        "image/webp"
      );

      res.setHeader(
        "Cache-Control",
        "private, no-store"
      );

      res.setHeader(
        "X-Content-Type-Options",
        "nosniff"
      );

      res.send(data);
    } catch (error) {
      sendError(res, error);
    }
  }
);

// ========================================
// ファイル閲覧・ダウンロード共通処理
// ========================================

async function sendFile(
  req: Request,
  res: Response,
  download: boolean
): Promise<void> {
  const {
    companyId,
    fileId,
  } = req.params;

  if (
    !isValidId(companyId) ||
    !isValidId(fileId)
  ) {
    res.status(400).json({
      error: "IDが正しくありません。",
    });
    return;
  }

  try {
    const file = await getFile(
      companyId,
      fileId
    );

    if (!file) {
      res.status(404).json({
        error: "ファイルが見つかりません。",
      });
      return;
    }

    if (
      !(await fileStorage.exists(
        "files",
        file.storage_key
      ))
    ) {
      res.status(404).json({
        error: "ファイル本体が見つかりません。",
      });
      return;
    }

    const data = await fileStorage.read(
      "files",
      file.storage_key
    );

    const mimeType =
      file.mime_type ||
      "application/octet-stream";

    const inline =
      !download &&
      PREVIEW_TYPES.has(mimeType);

    const disposition =
      inline ? "inline" : "attachment";

    res.setHeader(
      "Content-Type",
      inline
        ? mimeType
        : "application/octet-stream"
    );

    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename*=UTF-8''` +
        encodeFileName(file.name)
    );

    res.setHeader(
      "X-Content-Type-Options",
      "nosniff"
    );

    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; sandbox"
    );

    res.setHeader(
      "Cache-Control",
      "private, no-store"
    );

    res.send(data);
  } catch (error) {
    sendError(res, error);
  }
}

// ========================================
// ファイル閲覧
// ========================================

router.get(
  "/:companyId/:fileId/view",
  async (req: Request, res: Response) => {
    await sendFile(req, res, false);
  }
);

// ========================================
// ファイルダウンロード
// ========================================

router.get(
  "/:companyId/:fileId/download",
  async (req: Request, res: Response) => {
    await sendFile(req, res, true);
  }
);

// ========================================
// 画像回転・保存
// ========================================

router.post(
  "/:companyId/:fileId/rotate",
  async (req: Request, res: Response) => {
    const {
      companyId,
      fileId,
    } = req.params;

    if (
      !isValidId(companyId) ||
      !isValidId(fileId)
    ) {
      res.status(400).json({
        error: "IDが正しくありません。",
      });
      return;
    }

    let newStorageKey: string | null = null;
    let newThumbnailKey: string | null = null;

    let databaseSaved = false;
    let updateStarted = false;

    try {
      // 現在のファイル情報取得
      const file = await getFile(
        companyId,
        fileId
      );

      if (!file) {
        res.status(404).json({
          error: "ファイルが見つかりません。",
        });
        return;
      }

      // 回転可能な画像形式か確認
      if (!canRotateImage(file.mime_type)) {
        res.status(400).json({
          error:
            "このファイル形式は回転できません。",
        });
        return;
      }

      // 元ファイル存在確認
      if (
        !(await fileStorage.exists(
          "files",
          file.storage_key
        ))
      ) {
        res.status(404).json({
          error:
            "ファイル本体が見つかりません。",
        });
        return;
      }

      // 元画像読み込み
      const original =
        await fileStorage.read(
          "files",
          file.storage_key
        );

      // 右90度回転
      let rotated: Buffer;

      try {
        rotated = await rotateImage(
          original,
          file.mime_type
        );
      } catch (error) {
        console.warn(
          "Image rotation error:",
          error
        );

        res.status(422).json({
          error:
            "この画像を回転できませんでした。",
        });
        return;
      }

      // 保存容量確認
      if (
        rotated.length >
        50 * 1024 * 1024
      ) {
        res.status(413).json({
          error:
            "回転後の画像が50MBを超えています。",
        });
        return;
      }

      // 回転後のサムネイル生成
      const thumbnail =
        await createImageThumbnail(
          rotated
        );

      // 新しい保存キー生成
      const keys = createStorageKeys(
        companyId,
        file.name
      );

      // 回転後の画像本体を保存
      await fileStorage.save(
        "files",
        keys.storageKey,
        rotated
      );

      newStorageKey = keys.storageKey;

      // 回転後のサムネイルを保存
      await fileStorage.save(
        "thumbnails",
        keys.thumbnailKey,
        thumbnail
      );

      newThumbnailKey = keys.thumbnailKey;

      // DBの参照先を更新
      // 同時に別の端末で回転・削除された場合は
      // 更新しない
      updateStarted = true;

      const result = await pool.query(
        `
        UPDATE customer.files
        SET
          storage_key = $1,
          thumbnail_key = $2,
          size = $3,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $4
          AND company_id = $5
          AND storage_key = $6
          AND deleted_at IS NULL
          AND EXISTS (
            SELECT 1
            FROM customer.companies c
            WHERE c.id = customer.files.company_id
              AND c.deleted_at IS NULL
          )
        RETURNING ${FILE_COLUMNS}
        `,
        [
          newStorageKey,
          newThumbnailKey,
          rotated.length,
          fileId,
          companyId,
          file.storage_key,
        ]
      );

      if (result.rows.length === 0) {
        // 他の端末から更新された場合
        await cleanupFiles(
          newStorageKey,
          newThumbnailKey
        );

        res.status(409).json({
          error:
            "ファイルが変更されています。" +
            "再読み込みしてください。",
        });
        return;
      }

      databaseSaved = true;

      // DB更新成功後に旧ファイルを整理
      await cleanupFiles(
        file.storage_key,
        file.thumbnail_key
      );

      res.json({
        success: true,
        file: result.rows[0],
      });
    } catch (error) {
      // DB更新前の失敗なら新ファイルを整理
      if (
        !databaseSaved &&
        !updateStarted
      ) {
        await cleanupFiles(
          newStorageKey,
          newThumbnailKey
        );
      }

      // DB更新結果が不明な場合は
      // ファイル消失防止のため残しておく
      if (
        updateStarted &&
        !databaseSaved
      ) {
        console.warn(
          "Rotation update status unknown:",
          {
            companyId,
            fileId,
            newStorageKey,
            newThumbnailKey,
          }
        );
      }

      sendError(res, error);
    }
  }
);

// ========================================
// ファイル名・備考更新
// ========================================

router.patch(
  "/:companyId/:fileId",
  async (req: Request, res: Response) => {
    const {
      companyId,
      fileId,
    } = req.params;

    if (
      !isValidId(companyId) ||
      !isValidId(fileId)
    ) {
      res.status(400).json({
        error: "IDが正しくありません。",
      });
      return;
    }

    const {
      name,
      note,
    } = req.body ?? {};

    const assignments: string[] = [];
    const values: unknown[] = [];

    if (name !== undefined) {
      if (typeof name !== "string") {
        res.status(400).json({
          error:
            "ファイル名が正しくありません。",
        });
        return;
      }

      const normalizedName =
        normalizeFileName(name);

      if (
        !normalizedName ||
        normalizedName.length > 255
      ) {
        res.status(400).json({
          error:
            "ファイル名が正しくありません。",
        });
        return;
      }

      values.push(normalizedName);

      assignments.push(
        `name = $${values.length}`
      );
    }

    if (note !== undefined) {
      if (
        note !== null &&
        typeof note !== "string"
      ) {
        res.status(400).json({
          error:
            "備考が正しくありません。",
        });
        return;
      }

      values.push(
        typeof note === "string"
          ? note.trim()
          : null
      );

      assignments.push(
        `note = $${values.length}`
      );
    }

    if (assignments.length === 0) {
      res.status(400).json({
        error: "更新項目がありません。",
      });
      return;
    }

    assignments.push(
      "updated_at = CURRENT_TIMESTAMP"
    );

    values.push(fileId);
    const fileIdIndex = values.length;

    values.push(companyId);
    const companyIdIndex = values.length;

    try {
      const result = await pool.query(
        `
        UPDATE customer.files
        SET ${assignments.join(", ")}
        WHERE id = $${fileIdIndex}
          AND company_id = $${companyIdIndex}
          AND deleted_at IS NULL
          AND EXISTS (
            SELECT 1
            FROM customer.companies c
            WHERE c.id = customer.files.company_id
              AND c.deleted_at IS NULL
          )
        RETURNING ${FILE_COLUMNS}
        `,
        values
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          error:
            "ファイルが見つかりません。",
        });
        return;
      }

      res.json({
        success: true,
        file: result.rows[0],
      });
    } catch (error) {
      sendError(res, error);
    }
  }
);

// ========================================
// ファイル削除（論理削除）
// ========================================

router.delete(
  "/:companyId/:fileId",
  async (req: Request, res: Response) => {
    const {
      companyId,
      fileId,
    } = req.params;

    if (
      !isValidId(companyId) ||
      !isValidId(fileId)
    ) {
      res.status(400).json({
        error: "IDが正しくありません。",
      });
      return;
    }

    try {
      const result = await pool.query(
        `
        UPDATE customer.files
        SET
          deleted_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
          AND company_id = $2
          AND deleted_at IS NULL
          AND EXISTS (
            SELECT 1
            FROM customer.companies c
            WHERE c.id = customer.files.company_id
              AND c.deleted_at IS NULL
          )
        RETURNING id
        `,
        [fileId, companyId]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          error:
            "ファイルが見つかりません。",
        });
        return;
      }

      res.json({
        success: true,
      });
    } catch (error) {
      sendError(res, error);
    }
  }
);

// ========================================
// アップロードエラー処理
// ========================================

router.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: import("express").NextFunction
  ) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({
          error:
            "ファイルサイズは50MBまでです。",
        });
        return;
      }

      res.status(400).json({
        error:
          "ファイルのアップロードに失敗しました。",
      });
      return;
    }

    next(error);
  }
);

export default router;
