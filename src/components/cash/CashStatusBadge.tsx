import { useTranslations } from "use-intl";
import { StatusBadge } from "@/components/ui/TablePanel";
import type { StatusTone } from "@/components/ui/TablePanel";
import type { CashStatus } from "@/lib/cashTransactions";

const statusTones: Record<CashStatus, StatusTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
};

export function CashStatusBadge({ status }: { status: CashStatus }) {
  const t = useTranslations("cash.statuses");

  return <StatusBadge label={t(status)} tone={statusTones[status]} />;
}
