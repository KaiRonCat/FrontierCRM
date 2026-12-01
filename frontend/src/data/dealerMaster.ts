export interface DealerMaster {
  id: number;
  old_code: string | null;
  name: string;
}

export const dealerMaster: DealerMaster[] = [
  { id: 0, old_code: "00", name: "本社" },
  { id: 10, old_code: "10", name: "熊本営業所" },
  { id: 20, old_code: "20", name: "宮崎営業所" },
  { id: 30, old_code: "30", name: "鹿児島営業所" },
  { id: 40, old_code: "40", name: "川村" },
  { id: 50, old_code: "50", name: "スピーディ販売" },
  { id: 60, old_code: "60", name: "スピーディ" },
  { id: 65, old_code: "65", name: "スピーディ（その他）" },
  { id: 70, old_code: "70", name: "ほくつう" },
  { id: 90, old_code: "90", name: "販売店" },
  { id: 100, old_code: "100", name: "ハードウェア保守料" },
  { id: 110, old_code: "110", name: "契約終了" },
];