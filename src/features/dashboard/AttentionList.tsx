import { useLocale, useTranslations } from "use-intl";
import { Icon } from "@/components/ui/Icon";
import { TablePanel } from "@/components/ui/TablePanel";
import { Link } from "@/i18n/navigation";
import { canOpen } from "@/lib/access";
import { useAccess } from "@/lib/accessContext";
import { formatCount, formatMoney } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";
import {
  accountingProjectHref,
  cashProjectHref,
  millingProjectHref,
  refiningProjectHref,
  settlementsProjectHref,
} from "@/lib/routes";
import type { AttentionItem } from "./dashboard";

function useAttentionHref(project: ProjectId) {
  const access = useAccess();

  return (item: AttentionItem): string => {
    switch (item.kind) {
      case "longGrindings":
        return millingProjectHref(project);
      case "goldNotWeighed":
        return refiningProjectHref(project);
      case "shipmentsToSettle":
        return settlementsProjectHref(project);
      case "unapprovedCash": {
        const accounting = accountingProjectHref(project);
        return canOpen(access, accounting) ? accounting : cashProjectHref(project);
      }
      case "unpaidTransport":
        return cashProjectHref(project);
    }
  };
}

function useAttentionText() {
  const t = useTranslations("dashboard.attention");
  const locale = useLocale();
  const count = (value: number) => formatCount(value, locale);
  const money = (value: number) => formatMoney(value, locale);

  return (item: AttentionItem): { label: string; detail: string } => {
    switch (item.kind) {
      case "longGrindings":
        return {
          label: t("longGrindings", { count: item.count }),
          detail: t("longGrindingsDetail", { hours: count(item.hours) }),
        };
      case "goldNotWeighed":
        return { label: t("goldNotWeighed", { count: item.count }), detail: "" };
      case "shipmentsToSettle":
        return {
          label: t("shipmentsToSettle", { count: item.count }),
          detail: t("customers", { count: item.customers }),
        };
      case "unapprovedCash":
        return {
          label: t("unapprovedCash", { count: item.incomeCount + item.expenseCount }),
          detail: t("unapprovedCashDetail", {
            income: money(item.incomeAmount),
            expense: money(item.expenseAmount),
          }),
        };
      case "unpaidTransport":
        return {
          label: t("unpaidTransport", { count: item.count }),
          detail: t("leftToPay", { amount: money(item.amount) }),
        };
    }
  };
}

export function AttentionList({
  project,
  items,
}: {
  project: ProjectId;
  items: readonly AttentionItem[];
}) {
  const t = useTranslations("dashboard.attention");
  const hrefOf = useAttentionHref(project);
  const textOf = useAttentionText();

  return (
    <TablePanel title={t("title")}>
      {items.length === 0 ? (
        <p className="text-ink-muted p-4 text-sm font-semibold">{t("empty")}</p>
      ) : (
        <ul className="divide-line divide-y">
          {items.map((item) => {
            const { label, detail } = textOf(item);

            return (
              <li key={item.kind}>
                <Link
                  href={hrefOf(item)}
                  className="hover:bg-surface-hover flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-ink text-sm font-bold">{label}</span>
                    {detail === "" ? null : (
                      <span className="text-ink-muted text-sm font-semibold">{detail}</span>
                    )}
                  </span>
                  <Icon name="arrow-right" className="text-ink-muted h-4 w-4 shrink-0" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </TablePanel>
  );
}
