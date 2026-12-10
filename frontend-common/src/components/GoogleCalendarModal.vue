<script setup lang="ts">
import { ref, watch } from "vue";

import {
  CalendarDays, // カレンダー
  X, // 閉じる
} from "@lucide/vue";

import "./GoogleCalendarModal.css";

const model = defineModel<boolean>({
  required: true,
});

const props = defineProps<{
  companyNames: string[];
  userEmail: string;
}>();

const title = ref("");
const visitDate = ref("");
const startTime = ref("09:00");
const endTime = ref("17:00");
const allDay = ref(false);
const description = ref("");
const errorMessage = ref("");

/* 日付をYYYY-MM-DD形式に変換 */
function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/* モーダル表示時の初期化 */
watch(model, (open) => {
  if (!open) return;

  title.value = props.companyNames.join("、");
  visitDate.value = formatLocalDate(new Date());
  startTime.value = "09:00";
  endTime.value = "17:00";
  allDay.value = false;
  description.value = "";
  errorMessage.value = "";
});

/* キャンセル */
function closeModal(): void {
  model.value = false;
}

/* Googleカレンダーを開く */
function openGoogleCalendar(): void {
  errorMessage.value = "";

  if (!title.value.trim()) {
    errorMessage.value = "予定タイトルを入力してください。";
    return;
  }

  if (!visitDate.value) {
    errorMessage.value = "訪問日を入力してください。";
    return;
  }

  if (!props.userEmail.trim()) {
    errorMessage.value = "ログインユーザーのメールアドレスを取得できません。";
    return;
  }

  const date = visitDate.value.replace(/-/g, "");

  let dates = "";

  if (allDay.value) {
    const nextDate = new Date(
      `${visitDate.value}T00:00:00`
    );

    nextDate.setDate(nextDate.getDate() + 1);

    const next = formatLocalDate(nextDate).replace(/-/g, "");

    dates = `${date}/${next}`;
  } else {
    if (!startTime.value || !endTime.value) {
      errorMessage.value = "開始時刻と終了時刻を入力してください。";
      return;
    }

    if (startTime.value >= endTime.value) {
      errorMessage.value = "終了時刻は開始時刻より後にしてください。";
      return;
    }

    const start = startTime.value.replace(/:/g, "");
    const end = endTime.value.replace(/:/g, "");

    dates = `${date}T${start}00/${date}T${end}00`;
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title.value.trim(),
    dates,
    details: description.value,
    ctz: "Asia/Tokyo",
    authuser: props.userEmail.trim(),
  });

  const url =
    `https://calendar.google.com/calendar/render?${params.toString()}`;

  window.open(
    url,
    "_blank",
    "noopener,noreferrer"
  );

  closeModal();
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="model"
      class="google-calendar-overlay"
      @click.self="closeModal"
    >
      <section
        class="google-calendar-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="google-calendar-title"
        @keydown.esc="closeModal"
      >

        <!-- ヘッダー -->
        <header class="google-calendar-header">
          <div class="google-calendar-heading">

            <!-- アイコン：カレンダー -->
            <CalendarDays
              :size="22"
              aria-hidden="true"
            />

            <h2 id="google-calendar-title">
              Googleカレンダー予定登録
            </h2>
          </div>

          <button
            type="button"
            class="google-calendar-close"
            title="閉じる"
            aria-label="閉じる"
            @click="closeModal"
          >
            <!-- アイコン：閉じる -->
            <X
              :size="20"
              aria-hidden="true"
            />
          </button>
        </header>

        <form @submit.prevent="openGoogleCalendar">

          <div class="google-calendar-body">

            <!-- 登録先 -->
            <div class="google-calendar-account">
              <span>登録先アカウント</span>
              <strong>{{ userEmail }}</strong>
            </div>

            <!-- 予定タイトル -->
            <div class="google-calendar-field">
              <label for="google-calendar-event-title">
                予定タイトル（選択：{{ companyNames.length }}社）
              </label>

              <textarea
                id="google-calendar-event-title"
                v-model="title"
                rows="3"
                required
              />
            </div>

            <!-- 訪問日 -->
            <div class="google-calendar-field">
              <label for="google-calendar-date">
                訪問日
              </label>

              <input
                id="google-calendar-date"
                v-model="visitDate"
                type="date"
                required
              />
            </div>

            <!-- 終日 -->
            <label class="google-calendar-all-day">
              <input
                v-model="allDay"
                type="checkbox"
              />
              終日
            </label>

            <!-- 開始・終了時刻 -->
            <div
              v-if="!allDay"
              class="google-calendar-time-row"
            >
              <div class="google-calendar-field">
                <label for="google-calendar-start">
                  開始時刻
                </label>

                <input
                  id="google-calendar-start"
                  v-model="startTime"
                  type="time"
                  required
                />
              </div>

              <div class="google-calendar-field">
                <label for="google-calendar-end">
                  終了時刻
                </label>

                <input
                  id="google-calendar-end"
                  v-model="endTime"
                  type="time"
                  required
                />
              </div>
            </div>

            <!-- 予定内容・備考 -->
            <div class="google-calendar-field">
              <label for="google-calendar-description">
                予定内容・備考
              </label>

              <textarea
                id="google-calendar-description"
                v-model="description"
                rows="4"
                placeholder="予定内容を入力"
              />
            </div>

            <!-- エラーメッセージ -->
            <div
              v-if="errorMessage"
              class="google-calendar-error"
              role="alert"
            >
              {{ errorMessage }}
            </div>

          </div>

          <!-- 操作ボタン -->
          <footer class="google-calendar-footer">
            <button
              type="button"
              class="google-calendar-cancel"
              @click="closeModal"
            >
              キャンセル
            </button>

            <button
              type="submit"
              class="google-calendar-submit"
            >
              <!-- アイコン：カレンダー -->
              <CalendarDays
                :size="18"
                aria-hidden="true"
              />

              Googleカレンダーを開く
            </button>
          </footer>

        </form>
      </section>
    </div>
  </Teleport>
</template>
