export interface DashboardWidget {
  id: string;
  type: "notice" | "iframe" | "company-search" | "history-matrix";
  title: string;
  displayMode: "button" | "thumbnail";
  x: number;
  y: number;
  width: number;
  height: number;
  order: number;
  visible: boolean;
  pinned: boolean;
  color?: string;
  url?: string;
  office?: string;
}