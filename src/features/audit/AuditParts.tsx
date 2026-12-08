import { useTranslations } from "use-intl";
import { StatusBadge } from "@/components/ui/TablePanel";
import type { StatusTone } from "@/components/ui/TablePanel";
import type { AuditAction } from "./audit";

const actionTones: Record<AuditAction, StatusTone> = {
  create: "success",
  update: "active",
  delete: "warning",
};

export function ActionBadge({ action }: { action: AuditAction }) {
  const t = useTranslations("auditLog.actions");

  return <StatusBadge label={t(action)} tone={actionTones[action]} />;
}
