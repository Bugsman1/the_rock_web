import type { IconName } from "@/components/ui/Icon";
import { canOpen } from "@/lib/access";
import type { Access } from "@/lib/access";
import {
  ACCOUNTING_HREF,
  AUDIT_LOG_HREF,
  CASH_HREF,
  DAILY_CASH_HREF,
  REFINING_BOX_HREF,
  CUSTOMERS_HREF,
  DASHBOARD_HREF,
  EMPLOYEES_HREF,
  INVENTORY_HREF,
  MILLING_HREF,
  REFINING_HREF,
  SETTLEMENTS_HREF,
  SHIPMENTS_HREF,
  SUPPLIERS_HREF,
  USERS_HREF,
  VEHICLES_HREF,
  MINES_HREF,
  PARK_CASH_HREF,
} from "@/lib/routes";

type NavItemKey =
  | "dashboard"
  | "shipments"
  | "milling"
  | "refining"
  | "dailyCash"
  | "parkCash"
  | "refiningBox"
  | "customers"
  | "settlement"
  | "accounting"
  | "treasury"
  | "vehicles"
  | "mines"
  | "employees"
  | "inventory"
  | "suppliers"
  | "users"
  | "auditLog";

type NavGroupKey = "operations" | "accounts" | "resources" | "management";

type NavItem = {
  key: NavItemKey;
  href: string;
  icon: IconName;
};

type NavGroup = {
  key: NavGroupKey | null;
  items: readonly NavItem[];
};

const navGroups: readonly NavGroup[] = [
  {
    key: null,
    items: [{ key: "dashboard", href: DASHBOARD_HREF, icon: "layout-dashboard" }],
  },
  {
    key: "operations",
    items: [
      { key: "shipments", href: SHIPMENTS_HREF, icon: "truck-delivery" },
      { key: "milling", href: MILLING_HREF, icon: "mill" },
      { key: "refining", href: REFINING_HREF, icon: "flame" },
      { key: "dailyCash", href: DAILY_CASH_HREF, icon: "banknotes" },
      { key: "parkCash", href: PARK_CASH_HREF, icon: "building-bank" },
      { key: "refiningBox", href: REFINING_BOX_HREF, icon: "flask" },
    ],
  },
  {
    key: "accounts",
    items: [
      { key: "customers", href: CUSTOMERS_HREF, icon: "users-four" },
      { key: "settlement", href: SETTLEMENTS_HREF, icon: "receipt" },
      { key: "accounting", href: ACCOUNTING_HREF, icon: "calculator" },
      { key: "treasury", href: CASH_HREF, icon: "building-bank" },
      { key: "vehicles", href: VEHICLES_HREF, icon: "tool" },
    ],
  },
  {
    key: "resources",
    items: [
      { key: "employees", href: EMPLOYEES_HREF, icon: "id-badge" },
      { key: "inventory", href: INVENTORY_HREF, icon: "packages" },
      { key: "suppliers", href: SUPPLIERS_HREF, icon: "supplier" },
      { key: "mines", href: MINES_HREF, icon: "pick" },
    ],
  },
  {
    key: "management",
    items: [
      { key: "users", href: USERS_HREF, icon: "shield-lock" },
      { key: "auditLog", href: AUDIT_LOG_HREF, icon: "history" },
    ],
  },
];

export function navGroupsFor(access: Access, hasParks = false): readonly NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => canOpen(access, item.href) && (hasParks || item.key !== "parkCash"),
      ),
    }))
    .filter((group) => group.items.length > 0);
}
