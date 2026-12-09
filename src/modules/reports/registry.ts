import { BarChart3, Boxes, HandCoins, LineChart, PiggyBank, Scale, Wheat, Wallet } from "lucide-react";

/**
 * Reports centre (docs/specs/reports-analytics.md section 3). Each report has its own route
 * /reports/<key>; reports not built yet are listed as planned so the owner can pick the order.
 */
export type ReportGroup = "livestock" | "feedInventory" | "money";

export interface ReportDef {
  key: string;
  group: ReportGroup;
  icon: typeof Wheat;
  /** Route when the report exists. */
  href?: string;
}

export const REPORT_GROUPS: ReportGroup[] = ["livestock", "feedInventory", "money"];

export const REPORTS: ReportDef[] = [
  { key: "batchProfit", group: "livestock", icon: PiggyBank },
  { key: "weights", group: "livestock", icon: Scale },
  { key: "feed", group: "feedInventory", icon: Wheat, href: "/reports/feed" },
  { key: "inventoryValue", group: "feedInventory", icon: Boxes },
  { key: "profitLoss", group: "money", icon: BarChart3 },
  { key: "cashFlow", group: "money", icon: Wallet },
  { key: "expenses", group: "money", icon: LineChart },
  { key: "outstanding", group: "money", icon: HandCoins },
];

