import { useLocale, useTranslations } from "use-intl";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { dailyCashProjectHref } from "@/lib/routes";
import { shareOfTotal } from "./dashboard";
import type { TodayFigures } from "./dashboard";
import { Figure, FigureCard, IconChip } from "./FigureCard";
import type { ChipTone } from "./FigureCard";

type Cash = NonNullable<TodayFigures["cash"]>;

type BalanceKey =
  | "pendingIncome"
  | "pendingExpense"
  | "ownerBalance"
  | "dailyBalance"
  | "refinersBalance"
  | "eastParkBalance"
  | "westParkBalance";

const highlightTones = {
  success: "bg-success-50 border-success-100",
  danger: "bg-danger-50 border-danger-100",
  brand: "bg-brand-50 border-brand-100",
} as const;

type HighlightProps = {
  icon: IconName;
  tone: keyof typeof highlightTones & ChipTone;
  label: string;
  value: number;
  valueClassName?: string;
  note?: string;
};

function Highlight({ icon, tone, label, value, valueClassName, note }: HighlightProps) {
  const locale = useLocale();

  return (
    <div
      className={cn(
        "rounded-field flex items-start justify-between gap-3 border p-4",
        highlightTones[tone],
      )}
    >
      <div className="flex flex-col gap-2">
        <dl>
          <Figure
            label={label}
            value={formatMoney(value, locale)}
            zero={value === 0}
            large
            valueClassName={valueClassName}
          />
        </dl>
        {note === undefined ? null : (
          <span
            className={cn(
              "bg-surface w-fit rounded-full px-2 py-0.5 text-xs font-bold",
              valueClassName,
            )}
          >
            {note}
          </span>
        )}
      </div>
      <IconChip icon={icon} tone={tone} />
    </div>
  );
}

function NetHighlight({ net }: { net: number }) {
  const t = useTranslations("dashboard.today.cash");
  const negative = net < 0;

  return (
    <Highlight
      icon={negative ? "arrow-down" : "arrow-up"}
      tone="brand"
      label={t("net")}
      value={net}
      valueClassName={negative ? "text-danger-700" : "text-success-700"}
      note={net === 0 ? undefined : t(negative ? "negative" : "positive")}
    />
  );
}

function BalanceStrip({ cash, showParks }: { cash: Cash; showParks: boolean }) {
  const t = useTranslations("dashboard.today.cash");
  const locale = useLocale();
  const balances: readonly { key: BalanceKey; icon: IconName; value: number; pending?: true }[] = [
    { key: "pendingIncome", icon: "clock", value: cash.pendingIncome, pending: true },
    { key: "pendingExpense", icon: "clock", value: cash.pendingExpense, pending: true },
    { key: "ownerBalance", icon: "building-bank", value: cash.ownerBalance },
    { key: "dailyBalance", icon: "banknotes", value: cash.dailyBalance },
    { key: "refinersBalance", icon: "flame", value: cash.refinersBalance },
    ...(showParks
      ? ([
          { key: "eastParkBalance", icon: "banknotes", value: cash.eastParkBalance },
          { key: "westParkBalance", icon: "banknotes", value: cash.westParkBalance },
        ] as const)
      : []),
  ];

  return (
    <dl className="border-line flex flex-wrap border-y">
      {balances.map((balance) => (
        <div
          key={balance.key}
          className="border-line min-w-40 flex-1 border-e px-4 py-3 last:border-e-0"
        >
          <Figure
            label={t(balance.key)}
            icon={balance.icon}
            value={formatMoney(balance.value, locale)}
            zero={balance.value === 0}
            valueClassName={balance.pending === true ? "text-warning-700" : undefined}
          />
        </div>
      ))}
    </dl>
  );
}

function ExpensesByCategory({ rows }: { rows: Cash["expensesByCategory"] }) {
  const t = useTranslations("dashboard.today.cash");
  const locale = useLocale();
  const amounts = rows.map((row) => row.amount);

  if (rows.length === 0) {
    return <p className="text-ink-muted text-sm font-semibold">{t("noExpenses")}</p>;
  }

  return (
    <table className="w-full">
      <thead>
        <tr className="text-ink-muted text-xs font-bold uppercase">
          <th className="pb-2 text-start">{t("category")}</th>
          <th className="hidden pb-2 sm:table-cell" />
          <th className="pb-2 text-end">{t("amount")}</th>
        </tr>
      </thead>
      <tbody className="divide-line divide-y">
        {rows.map((row) => {
          const share = shareOfTotal(row.amount, amounts);

          return (
            <tr key={row.category}>
              <td className="py-2.5">
                <span className="text-ink flex items-center gap-2.5 text-sm font-semibold">
                  <IconChip icon="receipt" tone="brand" />
                  <span dir="auto">{row.label}</span>
                </span>
              </td>
              <td className="hidden w-2/5 px-4 py-2.5 sm:table-cell">
                <span className="flex items-center gap-2">
                  <span className="bg-line-subtle h-1.5 flex-1 overflow-hidden rounded-full">
                    <span
                      className="bg-brand-600 block h-full rounded-full"
                      style={{ width: `${share}%` }}
                    />
                  </span>
                  <span className="text-ink-muted w-10 text-end text-xs font-semibold tabular-nums">
                    {share}%
                  </span>
                </span>
              </td>
              <td className="text-ink py-2.5 text-end text-sm font-bold tabular-nums">
                {formatMoney(row.amount, locale)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function CashCard({
  project,
  cash,
  showParks,
}: {
  project: string;
  cash: Cash;
  showParks: boolean;
}) {
  const t = useTranslations("dashboard.today.cash");
  const locale = useLocale();

  return (
    <FigureCard
      icon="banknotes"
      tone="brand"
      title={t("title")}
      link={{ href: dailyCashProjectHref(project), label: t("open") }}
      badge={
        cash.pendingExpense > 0 ? (
          <span className="bg-warning-50 text-warning-700 border-warning-100 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold">
            <Icon name="clock" className="h-4 w-4" />
            {t("pending", { amount: formatMoney(cash.pendingExpense, locale) })}
          </span>
        ) : null
      }
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Highlight icon="arrow-down" tone="success" label={t("income")} value={cash.income} />
        <Highlight icon="arrow-up" tone="danger" label={t("expense")} value={cash.expense} />
        <NetHighlight net={cash.net} />
      </div>

      <BalanceStrip cash={cash} showParks={showParks} />

      <ExpensesByCategory rows={cash.expensesByCategory} />
    </FigureCard>
  );
}
