<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
} from "vue";

import {
  Download,
  Trash2,
  RotateCw,
  Camera,
  Images,
  FolderOpen,
  Plus,
} from "@lucide/vue";

import {
  getCompanyFiles,
  uploadCompanyFile,
  getCompanyFileThumbnail,
  downloadCompanyFile,
  rotateCompanyFile,
  updateCompanyFile,
  deleteCompanyFile,
  type CompanyFile,
} from "../../data/fileApi";

import "./CompanyFiles.css";

// ========================================
// Props
// ========================================

const props = defineProps<{
  companyId: string | number;
}>();

// ========================================
// 状態管理
// ========================================

const files = ref<CompanyFile[]>([]);

const loading = ref(false);
const uploading = ref(false);
const dragging = ref(false);

const errorMessage = ref("");
const uploadMessage = ref("");

const fileInput =
  ref<HTMLInputElement | null>(null);

const cameraInput =
  ref<HTMLInputElement | null>(null);

const galleryInput =
  ref<HTMLInputElement | null>(null);

const addMenuRef =
  ref<HTMLElement | null>(null);

const showAddMenu = ref(false);

const isMobile = ref(false);

const thumbnailUrls =
  ref<Record<string, string>>({});

const noteDrafts =
  ref<Record<string, string>>({});

const fileOperations =
  ref<Record<string, string>>({});

const noteErrors =
  ref<Record<string, string>>({});

let loadVersion = 0;
let dragCount = 0;
let disposed = false;

let mobileMediaQuery:
  MediaQueryList | null = null;

// ========================================
// 操作状態
// ========================================

const hasFileOperation = computed(() =>
  Object.values(
    fileOperations.value
  ).some(Boolean)
);

const canUpload = computed(() =>
  !uploading.value &&
  !loading.value &&
  !hasFileOperation.value
);

function isCurrentCompany(
  companyId: string | number
): boolean {
  return (
    !disposed &&
    String(companyId) ===
      String(props.companyId)
  );
}

function isFileBusy(
  file: CompanyFile
): boolean {
  return Boolean(
    fileOperations.value[String(file.id)]
  );
}

function setFileOperation(
  fileId: string | number,
  operation: string
): void {
  fileOperations.value[String(fileId)] =
    operation;
}

function clearFileOperation(
  fileId: string | number
): void {
  delete fileOperations.value[
    String(fileId)
  ];
}

// ========================================
// ファイル形式
// ========================================

function getFileExtension(
  name: string
): string {
  return (
    name.split(".").length > 1
      ? name.split(".").pop() ?? ""
      : ""
  ).toUpperCase();
}

function getFileType(
  file: CompanyFile
): string {
  const extension =
    getFileExtension(file.name);

  if (file.mime_type?.startsWith("image/")) {
    return "image";
  }

  if (extension === "PDF") {
    return "pdf";
  }

  if (
    ["DOC", "DOCX"].includes(extension)
  ) {
    return "word";
  }

  if (
    ["XLS", "XLSX", "CSV"].includes(extension)
  ) {
    return "excel";
  }

  if (
    ["PPT", "PPTX"].includes(extension)
  ) {
    return "powerpoint";
  }

  return "other";
}

// ========================================
// 回転可能な画像
// ========================================

function canRotate(
  file: CompanyFile
): boolean {
  return [
    "image/jpeg",
    "image/png",
    "image/webp",
  ].includes(file.mime_type ?? "");
}

// ========================================
// エラー表示
// ========================================

function showError(
  error: unknown
): void {
  if (disposed) {
    return;
  }

  errorMessage.value =
    error instanceof Error
      ? error.message
      : "ファイル処理に失敗しました。";
}

// ========================================
// サムネイルURL解放
// ========================================

function removeThumbnailUrl(
  fileId: string | number
): void {
  const key = String(fileId);

  const url =
    thumbnailUrls.value[key];

  if (url) {
    URL.revokeObjectURL(url);

    delete thumbnailUrls.value[key];
  }
}

function clearThumbnailUrls(): void {
  for (const url of Object.values(
    thumbnailUrls.value
  )) {
    URL.revokeObjectURL(url);
  }

  thumbnailUrls.value = {};
}

// ========================================
// サムネイル取得
// ========================================

async function loadThumbnail(
  companyId: string | number,
  file: CompanyFile,
  version: number
): Promise<void> {
  if (!file.has_thumbnail) {
    return;
  }

  try {
    const blob =
      await getCompanyFileThumbnail(
        companyId,
        file.id
      );

    if (
      !isCurrentCompany(companyId) ||
      version !== loadVersion ||
      !files.value.some(
        (item) =>
          String(item.id) ===
          String(file.id)
      )
    ) {
      return;
    }

    const key = String(file.id);

    removeThumbnailUrl(file.id);

    thumbnailUrls.value[key] =
      URL.createObjectURL(blob);
  } catch {
    // 取得失敗時はファイル形式アイコン
  }
}

// ========================================
// メモ初期化
// ========================================

function initializeNoteDrafts(
  newFiles: CompanyFile[]
): void {
  const previousDrafts =
    noteDrafts.value;

  const previousFiles =
    files.value;

  const nextDrafts:
    Record<string, string> = {};

  for (const file of newFiles) {
    const key = String(file.id);

    const previousFile =
      previousFiles.find(
        (item) =>
          String(item.id) === key
      );

    const previousDraft =
      previousDrafts[key];

    // 未保存メモがある場合は維持
    if (
      previousFile &&
      previousDraft !== undefined &&
      previousDraft !==
        (previousFile.note ?? "")
    ) {
      nextDrafts[key] =
        previousDraft;
    } else {
      nextDrafts[key] =
        file.note ?? "";
    }
  }

  noteDrafts.value = nextDrafts;
}

// ========================================
// ファイル一覧取得
// ========================================

async function loadFiles(): Promise<void> {
  const version = ++loadVersion;
  const companyId = props.companyId;

  loading.value = true;
  errorMessage.value = "";

  try {
    const result =
      await getCompanyFiles(companyId);

    if (
      !isCurrentCompany(companyId) ||
      version !== loadVersion
    ) {
      return;
    }

    clearThumbnailUrls();

    initializeNoteDrafts(
      result.files
    );

    files.value = result.files;

    // 同時通信数を制限
    for (
      let index = 0;
      index < result.files.length;
      index += 4
    ) {
      if (
        !isCurrentCompany(companyId) ||
        version !== loadVersion
      ) {
        return;
      }

      await Promise.all(
        result.files
          .slice(index, index + 4)
          .map((file) =>
            loadThumbnail(
              companyId,
              file,
              version
            )
          )
      );
    }
  } catch (error) {
    if (
      isCurrentCompany(companyId) &&
      version === loadVersion
    ) {
      showError(error);
    }
  } finally {
    if (version === loadVersion) {
      loading.value = false;
    }
  }
}

// ========================================
// スマートフォン判定
// ========================================

function updateMobileState(): void {
  isMobile.value =
    mobileMediaQuery?.matches ??
    false;

  if (!isMobile.value) {
    showAddMenu.value = false;
  }
}

// ========================================
// ファイル追加メニュー
// ========================================

function openAddMenu(): void {
  if (!canUpload.value) {
    return;
  }

  if (isMobile.value) {
    showAddMenu.value =
      !showAddMenu.value;
  } else {
    selectFiles();
  }
}

function closeAddMenu(): void {
  showAddMenu.value = false;
}

function onOutsideClick(
  event: PointerEvent
): void {
  if (!showAddMenu.value) {
    return;
  }

  if (
    event.target instanceof Node &&
    !addMenuRef.value?.contains(
      event.target
    )
  ) {
    closeAddMenu();
  }
}

function onKeyDown(
  event: KeyboardEvent
): void {
  if (event.key === "Escape") {
    closeAddMenu();
  }
}

// ========================================
// 通常ファイル選択
// ========================================

function selectFiles(): void {
  if (!canUpload.value) {
    return;
  }

  closeAddMenu();

  fileInput.value?.click();
}

// ========================================
// カメラ撮影
// ========================================

function selectCamera(): void {
  if (!canUpload.value) {
    return;
  }

  closeAddMenu();

  cameraInput.value?.click();
}

// ========================================
// ギャラリー選択
// ========================================

function selectGallery(): void {
  if (!canUpload.value) {
    return;
  }

  closeAddMenu();

  galleryInput.value?.click();
}

// ========================================
// 選択ファイル取得
// ========================================

async function onFileSelected(
  event: Event
): Promise<void> {
  const input =
    event.target as HTMLInputElement;

  const selectedFiles =
    Array.from(input.files ?? []);

  input.value = "";

  await uploadFiles(selectedFiles);
}

// ========================================
// ファイル登録
// ========================================

async function uploadFiles(
  selectedFiles: File[]
): Promise<void> {
  if (
    !canUpload.value ||
    selectedFiles.length === 0
  ) {
    return;
  }

  const companyId = props.companyId;

  uploading.value = true;
  errorMessage.value = "";

  const errors: string[] = [];

  let completed = 0;

  try {
    for (const file of selectedFiles) {
      if (
        !isCurrentCompany(companyId)
      ) {
        break;
      }

      uploadMessage.value =
        `登録中 ${completed + 1}` +
        ` / ${selectedFiles.length}`;

      try {
        if (
          file.size >
          50 * 1024 * 1024
        ) {
          throw new Error(
            "50MBを超えています。"
          );
        }

        if (file.size === 0) {
          throw new Error(
            "空のファイルです。"
          );
        }

        await uploadCompanyFile(
          companyId,
          file
        );
      } catch (error) {
        errors.push(
          `${file.name}：${
            error instanceof Error
              ? error.message
              : "登録失敗"
          }`
        );
      }

      completed++;
    }

    if (
      isCurrentCompany(companyId)
    ) {
      await loadFiles();

      if (errors.length > 0) {
        errorMessage.value =
          [
            errorMessage.value,
            ...errors,
          ]
            .filter(Boolean)
            .join("\n");
      }
    }
  } finally {
    uploading.value = false;
    uploadMessage.value = "";
  }
}

// ========================================
// ドラッグ＆ドロップ
// ========================================

function onDragEnter(
  event: DragEvent
): void {
  if (
    !event.dataTransfer?.types.includes(
      "Files"
    ) ||
    !canUpload.value
  ) {
    return;
  }

  dragCount++;
  dragging.value = true;
}

function onDragOver(
  event: DragEvent
): void {
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect =
      canUpload.value
        ? "copy"
        : "none";
  }
}

function onDragLeave(): void {
  dragCount = Math.max(
    0,
    dragCount - 1
  );

  if (dragCount === 0) {
    dragging.value = false;
  }
}

async function onDrop(
  event: DragEvent
): Promise<void> {
  dragCount = 0;
  dragging.value = false;

  const selectedFiles = Array.from(
    event.dataTransfer?.files ?? []
  );

  await uploadFiles(selectedFiles);
}

// ========================================
// ファイル情報更新
// ========================================

function replaceFile(
  updatedFile: CompanyFile
): void {
  files.value = files.value.map(
    (file) =>
      String(file.id) ===
      String(updatedFile.id)
        ? updatedFile
        : file
  );
}

// ========================================
// メモ自動保存
// ========================================

async function saveNote(
  file: CompanyFile
): Promise<void> {
  if (
    isFileBusy(file) ||
    uploading.value ||
    loading.value
  ) {
    return;
  }

  const key = String(file.id);

  const note =
    (
      noteDrafts.value[key] ?? ""
    ).trim();

  const currentFile =
    files.value.find(
      (item) =>
        String(item.id) === key
    );

  if (!currentFile) {
    return;
  }

  if (
    note ===
    (currentFile.note ?? "")
  ) {
    noteDrafts.value[key] = note;

    delete noteErrors.value[key];

    return;
  }

  const companyId = props.companyId;

  setFileOperation(
    file.id,
    "メモ保存中..."
  );

  delete noteErrors.value[key];

  try {
    const result =
      await updateCompanyFile(
        companyId,
        file.id,
        {
          note: note || null,
        }
      );

    if (!result.success) {
      throw new Error(
        "メモを保存できませんでした。"
      );
    }

    if (
      !isCurrentCompany(companyId)
    ) {
      return;
    }

    replaceFile(result.file);

    noteDrafts.value[key] =
      result.file.note ?? "";
  } catch (error) {
    if (
      isCurrentCompany(companyId)
    ) {
      noteErrors.value[key] =
        error instanceof Error
          ? error.message
          : "メモを保存できませんでした。";
    }
  } finally {
    if (
      isCurrentCompany(companyId)
    ) {
      clearFileOperation(file.id);
    }
  }
}

// ========================================
// メモ入力
// ========================================

function onNoteInput(
  file: CompanyFile,
  event: Event
): void {
  const input =
    event.target as HTMLTextAreaElement;

  noteDrafts.value[
    String(file.id)
  ] = input.value;
}

// ========================================
// メモ変更確認
// ========================================

function isNoteChanged(
  file: CompanyFile
): boolean {
  return (
    (
      noteDrafts.value[
        String(file.id)
      ] ?? ""
    ).trim() !==
    (file.note ?? "")
  );
}

// ========================================
// Enterでメモ保存
// Shift + Enterで改行
// ========================================

function onNoteKeyDown(
  event: KeyboardEvent
): void {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.isComposing
  ) {
    return;
  }

  event.preventDefault();

  const input =
    event.target as HTMLTextAreaElement;

  input.blur();
}

// ========================================
// 画像回転・保存
// ========================================

async function rotateFile(
  file: CompanyFile
): Promise<void> {
  if (
    !canRotate(file) ||
    isFileBusy(file) ||
    uploading.value ||
    loading.value
  ) {
    return;
  }

  const companyId = props.companyId;
  const version = loadVersion;

  errorMessage.value = "";

  setFileOperation(
    file.id,
    "回転保存中..."
  );

  try {
    const result =
      await rotateCompanyFile(
        companyId,
        file.id
      );

    if (!result.success) {
      throw new Error(
        "画像を回転できませんでした。"
      );
    }

    if (
      !isCurrentCompany(companyId)
    ) {
      return;
    }

    replaceFile(result.file);

    removeThumbnailUrl(file.id);

    await loadThumbnail(
      companyId,
      result.file,
      version
    );
  } catch (error) {
    if (
      isCurrentCompany(companyId)
    ) {
      showError(error);
    }
  } finally {
    if (
      isCurrentCompany(companyId)
    ) {
      clearFileOperation(file.id);
    }
  }
}

// ========================================
// ダウンロード
// ========================================

async function downloadFile(
  file: CompanyFile
): Promise<void> {
  if (
    isFileBusy(file) ||
    uploading.value ||
    loading.value
  ) {
    return;
  }

  const companyId = props.companyId;

  errorMessage.value = "";

  setFileOperation(
    file.id,
    "ダウンロード中..."
  );

  try {
    await downloadCompanyFile(
      companyId,
      file.id,
      file.name
    );
  } catch (error) {
    if (
      isCurrentCompany(companyId)
    ) {
      showError(error);
    }
  } finally {
    if (
      isCurrentCompany(companyId)
    ) {
      clearFileOperation(file.id);
    }
  }
}

// ========================================
// ファイル削除
// ========================================

async function removeFile(
  file: CompanyFile
): Promise<void> {
  if (
    isFileBusy(file) ||
    uploading.value ||
    loading.value
  ) {
    return;
  }

  const key = String(file.id);

  const label =
    noteDrafts.value[key]?.trim() ||
    file.note ||
    file.name;

  if (
    !window.confirm(
      `「${label}」を削除しますか？`
    )
  ) {
    return;
  }

  const companyId = props.companyId;

  errorMessage.value = "";

  setFileOperation(
    file.id,
    "削除中..."
  );

  try {
    const result =
      await deleteCompanyFile(
        companyId,
        file.id
      );

    if (!result.success) {
      throw new Error(
        "ファイルを削除できませんでした。"
      );
    }

    if (
      !isCurrentCompany(companyId)
    ) {
      return;
    }

    removeThumbnailUrl(file.id);

    files.value = files.value.filter(
      (item) =>
        String(item.id) !== key
    );

    delete noteDrafts.value[key];
    delete noteErrors.value[key];
  } catch (error) {
    if (
      isCurrentCompany(companyId)
    ) {
      showError(error);
    }
  } finally {
    if (
      isCurrentCompany(companyId)
    ) {
      clearFileOperation(file.id);
    }
  }
}

// ========================================
// 会社切替
// ========================================

watch(
  () => props.companyId,
  () => {
    files.value = [];

    clearThumbnailUrls();

    noteDrafts.value = {};
    noteErrors.value = {};
    fileOperations.value = {};

    closeAddMenu();

    void loadFiles();
  },
  {
    immediate: true,
  }
);

// ========================================
// 初期処理
// ========================================

onMounted(() => {
  mobileMediaQuery =
    window.matchMedia(
      "(pointer: coarse), (max-width: 768px)"
    );

  updateMobileState();

  mobileMediaQuery.addEventListener(
    "change",
    updateMobileState
  );

  document.addEventListener(
    "pointerdown",
    onOutsideClick
  );

  document.addEventListener(
    "keydown",
    onKeyDown
  );
});

// ========================================
// コンポーネント終了処理
// ========================================

onBeforeUnmount(() => {
  disposed = true;

  loadVersion++;

  clearThumbnailUrls();

  mobileMediaQuery?.removeEventListener(
    "change",
    updateMobileState
  );

  document.removeEventListener(
    "pointerdown",
    onOutsideClick
  );

  document.removeEventListener(
    "keydown",
    onKeyDown
  );
});
</script>

<template>
  <section
    class="company-files"
    :class="{
      'company-files-dragging': dragging,
    }"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent="onDragOver"
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <!-- ヘッダー -->
    <div class="company-files-header">
      <span class="company-files-title">
        ファイル

        <span class="company-files-count">
          （{{ files.length }}）
        </span>
      </span>

      <!-- 追加メニュー -->
      <div
        ref="addMenuRef"
        class="company-files-add-wrapper"
      >
        <button
          type="button"
          class="company-files-add"
          :disabled="!canUpload"
          :aria-expanded="showAddMenu"
          @click="openAddMenu"
        >
          <Plus :size="18" />

          追加
        </button>

        <div
          v-if="showAddMenu"
          class="company-files-add-menu"
        >
          <button
            type="button"
            @click="selectCamera"
          >
            <Camera :size="21" />

            写真を撮る
          </button>

          <button
            type="button"
            @click="selectGallery"
          >
            <Images :size="21" />

            ギャラリーから選択
          </button>

          <button
            type="button"
            @click="selectFiles"
          >
            <FolderOpen :size="21" />

            ファイルから選択
          </button>
        </div>
      </div>
    </div>

    <!-- 通常ファイル選択 -->
    <input
      ref="fileInput"
      type="file"
      multiple
      hidden
      @change="onFileSelected"
    />

    <!-- カメラ撮影 -->
    <input
      ref="cameraInput"
      type="file"
      accept="image/*"
      capture="environment"
      hidden
      @change="onFileSelected"
    />

    <!-- ギャラリー選択 -->
    <input
      ref="galleryInput"
      type="file"
      accept="image/*"
      multiple
      hidden
      @change="onFileSelected"
    />

    <!-- 登録状況 -->
    <div
      v-if="uploading"
      class="company-files-status"
    >
      {{ uploadMessage }}
    </div>

    <!-- エラー -->
    <div
      v-if="errorMessage"
      class="company-files-error"
      role="alert"
    >
      {{ errorMessage }}
    </div>

    <!-- ファイル一覧 -->
    <div class="company-files-list">
      <div
        v-if="loading && files.length === 0"
        class="company-files-empty"
      >
        読み込み中...
      </div>

      <div
        v-else-if="files.length === 0"
        class="company-files-empty"
      >
        ファイルはありません。
      </div>

      <!-- ファイルカード -->
      <article
        v-for="file in files"
        :key="file.id"
        class="company-file-card"
      >
        <!-- 操作アイコン -->
        <div class="company-file-actions">
          <!-- 画像回転 -->
          <button
            v-if="canRotate(file)"
            type="button"
            class="company-file-rotate"
            title="右へ90度回転して保存"
            aria-label="右へ90度回転して保存"
            :disabled="
              isFileBusy(file) ||
              uploading ||
              loading
            "
            @click="rotateFile(file)"
          >
            <RotateCw :size="20" />
          </button>

          <!-- ダウンロード -->
          <button
            type="button"
            class="company-file-download"
            title="ダウンロード"
            aria-label="ダウンロード"
            :disabled="
              isFileBusy(file) ||
              uploading ||
              loading
            "
            @click="downloadFile(file)"
          >
            <Download :size="20" />
          </button>

          <!-- 削除 -->
          <button
            type="button"
            class="company-file-delete"
            title="削除"
            aria-label="削除"
            :disabled="
              isFileBusy(file) ||
              uploading ||
              loading
            "
            @click="removeFile(file)"
          >
            <Trash2 :size="20" />
          </button>
        </div>

        <!-- サムネイル -->
        <div class="company-file-thumbnail">
          <img
            v-if="
              thumbnailUrls[String(file.id)]
            "
            :src="
              thumbnailUrls[String(file.id)]
            "
            :alt="
              file.note ||
              '登録画像'
            "
            draggable="false"
          />

          <!-- 画像以外のファイル -->
          <div
            v-else
            class="company-file-icon"
            :class="
              'company-file-icon-' +
              getFileType(file)
            "
          >
            <svg
              viewBox="0 0 64 76"
              aria-hidden="true"
            >
              <path
                d="M8 2 H40 L56 18 V74 H8 Z"
                fill="currentColor"
              />

              <path
                d="M40 2 V18 H56 Z"
                fill="white"
                opacity="0.4"
              />

              <path
                d="M18 30 H46 M18 38 H46"
                stroke="white"
                stroke-width="3"
                opacity="0.7"
              />
            </svg>

            <span>
              {{
                getFileExtension(file.name) ||
                "FILE"
              }}
            </span>
          </div>

          <!-- 処理中表示 -->
          <div
            v-if="
              fileOperations[String(file.id)] ===
              '回転保存中...'
            "
            class="company-file-processing"
          >
            <RotateCw
              :size="24"
              class="company-file-spinning"
            />

            回転保存中...
          </div>
        </div>

        <!-- メモ入力 -->
        <textarea
          class="company-file-note-input"
          :class="{
            'company-file-note-changed':
              isNoteChanged(file),
            'company-file-note-error':
              noteErrors[String(file.id)],
          }"
          :value="
            noteDrafts[String(file.id)] ?? ''
          "
          placeholder="メモを入力"
          aria-label="ファイルのメモ"
          rows="2"
          :disabled="
            isFileBusy(file) ||
            uploading ||
            loading
          "
          @input="
            onNoteInput(file, $event)
          "
          @blur="saveNote(file)"
          @keydown="onNoteKeyDown"
        />

        <!-- メモ保存エラー -->
        <div
          v-if="noteErrors[String(file.id)]"
          class="company-file-note-error-message"
          role="alert"
        >
          {{ noteErrors[String(file.id)] }}

          <button
            type="button"
            :disabled="
              isFileBusy(file) ||
              uploading ||
              loading
            "
            @click="saveNote(file)"
          >
            再保存
          </button>
        </div>

        <!-- 処理状況 -->
        <div
          v-if="
            fileOperations[String(file.id)] &&
            fileOperations[String(file.id)] !==
              '回転保存中...'
          "
          class="company-file-operation-status"
        >
          {{ fileOperations[String(file.id)] }}
        </div>
      </article>

      <!-- PC用ドロップ領域 -->
      <button
        v-if="!isMobile"
        type="button"
        class="company-files-dropzone"
        :disabled="!canUpload"
        @click="selectFiles"
      >
        <Plus :size="28" />

        <span>
          ファイルをドラッグ＆ドロップ
        </span>

        <span>
          またはクリックして選択
        </span>
      </button>

      <!-- スマートフォン用撮影・選択 -->
      <div
        v-else
        class="company-files-mobile-add"
      >
        <button
          type="button"
          :disabled="!canUpload"
          @click="selectCamera"
        >
          <Camera :size="25" />

          <span>撮影</span>
        </button>

        <button
          type="button"
          :disabled="!canUpload"
          @click="selectGallery"
        >
          <Images :size="25" />

          <span>写真</span>
        </button>

        <button
          type="button"
          :disabled="!canUpload"
          @click="selectFiles"
        >
          <FolderOpen :size="25" />

          <span>ファイル</span>
        </button>
      </div>
    </div>
  </section>
</template>
