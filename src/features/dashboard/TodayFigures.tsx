import { useLocale, useTranslations } from "use-intl";
import { StatGrid } from "@/components/ui/Cards";
import type { Stat } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import { TablePanel } from "@/components/ui/TablePanel";
import { formatCount, formatMoney, formatQuantity } from "@/lib/format";
import type { TodayFigures as Figures } from "./dashboard";

function FigurePanel({ title, stats }: { title: string; stats: readonly Stat[] }) {
  return (
    <TablePanel title={title}>
      <div className="p-4">
        <StatGrid stats={stats} />
      </div>
    </TablePanel>
  );
}

export function TodayFigures({ figures }: { figures: Figures }) {
  const t = useTranslations("dashboard.today");
  const locale = useLocale();
  const count = (value: number) => formatCount(value, locale);
  const money = (value: number) => formatMoney(value, locale);
  const grams = (value: number) => t("grams", { grams: formatQuantity(value, locale) });
  const { bags, grinders, refining, mercury, cash } = figures;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {bags === undefined ? null : (
        <FigurePanel
          title={t("bags.title")}
          stats={[
            { label: t("bags.arrived"), value: count(bags.arrived) },
            { label: t("bags.ground"), value: count(bags.ground) },
            { label: t("bags.grinding"), value: count(bags.grinding) },
            { label: t("bags.notGround"), value: count(bags.notGround) },
          ]}
        />
      )}

      {grinders === undefined ? null : (
        <FigurePanel
          title={t("grinders.title")}
          stats={[
            { label: t("grinders.total"), value: count(grinders.total) },
            { label: t("grinders.maintenance"), value: count(grinders.maintenance) },
          ]}
        />
      )}

      {refining === undefined ? null : (
        <FigurePanel
          title={t("refining.title")}
          stats={[
            { label: t("refining.gold"), value: grams(refining.goldGrams) },
            { label: t("refining.goldWithMercury"), value: grams(refining.goldWithMercuryGrams) },
            { label: t("refining.refinings"), value: count(refining.refinings) },
            { label: t("refining.notWeighed"), value: count(refining.notWeighed) },
          ]}
        />
      )}

      {mercury === undefined ? null : (
        <FigurePanel
          title={t("mercury.title")}
          stats={[
            { label: t("mercury.spent"), value: grams(mercury.spentGrams) },
            {
              label: t("mercury.remaining"),
              value: mercury.remainingGrams === undefined ? "—" : grams(mercury.remainingGrams),
            },
          ]}
        />
      )}

      {cash === undefined ? null : (
        <div className="lg:col-span-2">
          <TablePanel title={t("cash.title")}>
            <div className="border-line border-b-[1.5px] p-4">
              <StatGrid
                stats={[
                  { label: t("cash.income"), value: money(cash.income) },
                  { label: t("cash.expense"), value: money(cash.expense) },
                  { label: t("cash.net"), value: money(cash.net) },
                  { label: t("cash.pendingIncome"), value: money(cash.pendingIncome) },
                  { label: t("cash.pendingExpense"), value: money(cash.pendingExpense) },
                  { label: t("cash.ownerBalance"), value: money(cash.ownerBalance) },
                  { label: t("cash.dailyBalance"), value: money(cash.dailyBalance) },
                  { label: t("cash.refinersBalance"), value: money(cash.refinersBalance) },
                ]}
              />
            </div>
            <DataTable
              columns={[
                {
                  key: "category",
                  header: t("cash.category"),
                  className: "text-ink font-semibold",
                  cell: (row) => <span dir="auto">{row.label}</span>,
                },
                {
                  key: "amount",
                  header: t("cash.amount"),
                  align: "end",
                  className: "text-ink font-bold",
                  cell: (row) => money(row.amount),
                },
              ]}
              rows={cash.expensesByCategory}
              rowKey={(row) => row.category}
              empty={t("cash.noExpenses")}
            />
          </TablePanel>
        </div>
      )}
    </div>
  );
}
