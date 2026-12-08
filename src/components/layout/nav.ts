import {
  Banknote, BarChart3, Bell, Boxes, Gauge, HeartPulse, Map, PawPrint, Settings, ShoppingCart, Store, Users, Wheat,
} from "lucide-react";
import type { PermissionKey } from "@/core/auth/permissions";

export interface NavItem {
  href: string;
  key: string;
  icon: typeof Gauge;
  permission: PermissionKey;
}

export const NAV_GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: "operations",
    items: [
      { href: "/", key: "dashboard", icon: Gauge, permission: "dashboard.view" },
      { href: "/livestock", key: "livestock", icon: PawPrint, permission: "livestock.view" },
      { href: "/feed", key: "feed", icon: Wheat, permission: "feed.view" },
      { href: "/inventory", key: "inventory", icon: Boxes, permission: "inventory.view" },
      { href: "/veterinary", key: "veterinary", icon: HeartPulse, permission: "veterinary.view" },
      { href: "/land", key: "land", icon: Map, permission: "land.view" },
    ],
  },
  {
    key: "money",
    items: [
      { href: "/purchasing", key: "purchasing", icon: ShoppingCart, permission: "purchasing.view" },
      { href: "/sales", key: "sales", icon: Store, permission: "sales.view" },
      { href: "/finance", key: "finance", icon: Banknote, permission: "finance.view" },
      { href: "/payroll", key: "payroll", icon: Users, permission: "payroll.view" },
    ],
  },
  {
    key: "management",
    items: [
      { href: "/reports", key: "reports", icon: BarChart3, permission: "reports.view" },
      { href: "/notifications", key: "notifications", icon: Bell, permission: "dashboard.view" },
      { href: "/settings", key: "settings", icon: Settings, permission: "settings.manage" },
    ],
  },
];
