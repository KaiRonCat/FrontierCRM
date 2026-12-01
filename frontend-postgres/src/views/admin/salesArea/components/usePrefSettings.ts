
import { ref } from "vue";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../../../firebase";

export type Prefecture = {
  code: string;
  name: string;
};

type PrefectureSettingsData = {
  prefecture_settings?: {
    visible_codes?: string[];
    sort_order?: string[];
  };
};

export function usePrefSettings(prefectures: Prefecture[]) {
  const visibleCodes = ref<string[]>(prefectures.map((p) => p.code));
  const prefectureOrder = ref<string[]>(prefectures.map((p) => p.code));
  const loadingSettings = ref(false);
  const savingSettings = ref(false);
  const settingsError = ref("");

  const settingsRef = doc(db, "system_settings", "common");

  const orderedPrefectures = () => {
    const byCode = new Map(prefectures.map((p) => [p.code, p]));
    const result = prefectureOrder.value
      .map((code) => byCode.get(code))
      .filter((p): p is Prefecture => Boolean(p));

    for (const prefecture of prefectures) {
      if (!prefectureOrder.value.includes(prefecture.code)) {
        result.push(prefecture);
      }
    }

    return result;
  };

  const visiblePrefectures = () =>
    orderedPrefectures().filter((p) =>
      visibleCodes.value.includes(p.code)
    );

  async function loadSettings() {
    loadingSettings.value = true;
    settingsError.value = "";

    try {
      const snapshot = await getDoc(settingsRef);

      if (!snapshot.exists()) {
        visibleCodes.value = prefectures.map((p) => p.code);
        prefectureOrder.value = prefectures.map((p) => p.code);
        return;
      }

      const data = snapshot.data() as PrefectureSettingsData;
      const settings = data.prefecture_settings;
      const validCodes = new Set(prefectures.map((p) => p.code));

      visibleCodes.value = Array.isArray(settings?.visible_codes)
        ? settings.visible_codes.filter((code) => validCodes.has(code))
        : prefectures.map((p) => p.code);

      const savedOrder = Array.isArray(settings?.sort_order)
        ? settings.sort_order
        : [];

      prefectureOrder.value = [
        ...savedOrder.filter((code) => validCodes.has(code)),
        ...prefectures
          .map((p) => p.code)
          .filter((code) => !savedOrder.includes(code)),
      ];
    } catch (error) {
      console.error("都道府県設定の読み込みに失敗しました:", error);
      settingsError.value = "都道府県設定を読み込めませんでした。";
      visibleCodes.value = prefectures.map((p) => p.code);
      prefectureOrder.value = prefectures.map((p) => p.code);
    } finally {
      loadingSettings.value = false;
    }
  }

  async function saveSettings(settings: {
    visibleCodes: string[];
    prefectureOrder: string[];
  }) {
    savingSettings.value = true;
    settingsError.value = "";

    try {
      const validCodes = new Set(prefectures.map((p) => p.code));

      const nextVisibleCodes = settings.visibleCodes.filter((code) =>
        validCodes.has(code)
      );

      const nextOrder = settings.prefectureOrder.filter((code) =>
        validCodes.has(code)
      );

      for (const prefecture of prefectures) {
        if (!nextOrder.includes(prefecture.code)) {
          nextOrder.push(prefecture.code);
        }
      }

      await setDoc(
        settingsRef,
        {
          prefecture_settings: {
            visible_codes: nextVisibleCodes,
            sort_order: nextOrder,
          },
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );

      visibleCodes.value = nextVisibleCodes;
      prefectureOrder.value = nextOrder;
    } catch (error) {
      console.error("都道府県設定の保存に失敗しました:", error);
      settingsError.value = "都道府県設定を保存できませんでした。";
      throw error;
    } finally {
      savingSettings.value = false;
    }
  }

  return {
    visibleCodes,
    prefectureOrder,
    loadingSettings,
    savingSettings,
    settingsError,
    orderedPrefectures,
    visiblePrefectures,
    loadSettings,
    saveSettings,
  };
}
