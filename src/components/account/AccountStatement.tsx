import { useLocale, useTranslations } from "use-intl";
import { ActionButton, ActionLink } from "@/components/ui/ActionLink";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DetailCard } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { FilterMenu } from "@/components/ui/FilterMenu";
import { Icon } from "@/components/ui/Icon";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import type { PdfFile } from "@/components/ui/PdfPreview";
import { TablePanel } from "@/components/ui/TablePanel";
import { isLocale } from "@/i18n/locales";
import type { Locale } from "@/i18n/locales";
import { useReplace } from "@/i18n/navigation";
import type { Module } from "@/lib/access";
import { useCan } from "@/lib/accessContext";
import { accountDrawerParams, statementRangeParams } from "@/lib/accountStatement";
import type { AccountLine, AccountStatement, StatementRange } from "@/lib/accountStatement";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney } from "@/lib/format";

export function BalanceAmount({ amount }: { amount: number }) {
  const locale = useLocale();

  return <span className={cn(amount < 0 && "text-danger-700")}>{formatMoney(amount, locale)}</span>;
}

type AccountActionsProps = {
  module: Module;
  hrefFor: (drawer: Record<string, string>) => string;
  editLabel: string;
  deleteLabel: string;
};

export function AccountActions({ module, hrefFor, editLabel, deleteLabel }: AccountActionsProps) {
  const t = useTranslations("account.transactions");
  const can = useCan();

  return (
    <>
      {can(module, "add") ? (
        <>
          <ButtonLink href={hrefFor({ add: "income" })} variant="primary">
            <Icon name="plus" />
            {t("addIncome")}
          </ButtonLink>
          <ButtonLink href={hrefFor({ add: "expense" })} variant="primary">
            <Icon name="minus" />
            {t("addExpense")}
          </ButtonLink>
        </>
      ) : null}
      {can(module, "edit") ? (
        <ButtonLink href={hrefFor({ edit: "1" })} variant="secondary">
          <Icon name="pencil" />
          {editLabel}
        </ButtonLink>
      ) : null}
      {can(module, "delete") ? (
        <ButtonLink href={hrefFor({ delete: "1" })} variant="secondary">
          <Icon name="trash" />
          {deleteLabel}
        </ButtonLink>
      ) : null}
    </>
  );
}

export function AccountTotals({ statement }: { statement: AccountStatement }) {
  const t = useTranslations("account.statement");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);

  return (
    <DetailCard
      items={[
        { label: t("opening"), value: money(statement.openingBalance) },
        { label: t("income"), value: money(statement.income) },
        { label: t("expense"), value: money(statement.expense) },
        { label: t("closing"), value: money(statement.closingBalance) },
      ]}
    />
  );
}

export function StatementPdf({
  load,
}: {
  load: (language: Locale) => Promise<PdfFile | undefined>;
}) {
  const t = useTranslations("account.statement");
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview(load);

  return (
    <>
      <ActionButton
        icon="file-type-pdf"
        variant="ghost"
        busy={loading}
        ariaLabel={t("pdfLabel")}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {t("pdf")}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-danger-700 self-center text-[12px] font-semibold">
          {t("pdfFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} onClose={close} />
    </>
  );
}

type StatementLinks = {
  module: Module;
  range: StatementRange;
  hrefOf: (params: URLSearchParams) => string;
};

export function PeriodFilter({ range, hrefOf }: Omit<StatementLinks, "module">) {
  const t = useTranslations("account.statement");
  const replace = useReplace();

  return (
    <FilterMenu
      groups={[]}
      dateLabel={t("period")}
      state={{ selection: {}, client: "", from: range.from, to: range.to }}
      onApply={(state) => replace(hrefOf(statementRangeParams({ from: state.from, to: state.to })))}
    />
  );
}

function LineActions({ module, range, hrefOf, line }: StatementLinks & { line: AccountLine }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const can = useCan();
  const date = formatDateTime(line.at, locale);
  const hrefFor = (drawer: Record<string, string>) => hrefOf(accountDrawerParams(range, drawer));

  if (!line.editable) {
    return null;
  }

  return (
    <div className="flex justify-end gap-1">
      {can(module, "edit") ? (
        <ActionLink
          href={hrefFor({ transaction: line.id })}
          icon="pencil"
          variant="ghost"
          ariaLabel={t("statement.editLabel", { date })}
        >
          {t("edit")}
        </ActionLink>
      ) : null}
      {can(module, "delete") ? (
        <ActionLink
          href={hrefFor({ deleteTransaction: line.id })}
          icon="trash"
          variant="ghost"
          ariaLabel={t("statement.deleteLabel", { date })}
        >
          {t("delete")}
        </ActionLink>
      ) : null}
    </div>
  );
}

type AccountStatementTableProps = StatementLinks & {
  statement: AccountStatement;
  loadPdf: (language: Locale) => Promise<PdfFile | undefined>;
};

export function AccountStatementTable({
  module,
  range,
  hrefOf,
  statement,
  loadPdf,
}: AccountStatementTableProps) {
  const t = useTranslations("account.statement");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const amountOf = (line: AccountLine, type: AccountLine["type"]) =>
    line.type === type ? money(line.amount) : "—";
  const columns: DataColumn<AccountLine>[] = [
    {
      key: "date",
      header: t("columns.date"),
      className: "text-ink-muted font-semibold",
      cell: (line) => formatDateTime(line.at, locale),
    },
    {
      key: "category",
      header: t("columns.category"),
      className: "text-ink font-semibold",
      cell: (line) => <span dir="auto">{line.categoryName}</span>,
    },
    {
      key: "description",
      header: t("columns.description"),
      className: "text-ink-muted max-w-60 font-semibold",
      cell: (line) =>
        line.description === "" ? (
          "—"
        ) : (
          <span dir="auto" title={line.description} className="block truncate">
            {line.description}
          </span>
        ),
    },
    {
      key: "income",
      header: t("columns.income"),
      align: "end",
      className: "text-success-700 font-semibold",
      cell: (line) => amountOf(line, "income"),
    },
    {
      key: "expense",
      header: t("columns.expense"),
      align: "end",
      className: "text-danger-700 font-semibold",
      cell: (line) => amountOf(line, "expense"),
    },
    {
      key: "balance",
      header: t("columns.balance"),
      align: "end",
      className: "text-ink font-bold",
      cell: (line) => <BalanceAmount amount={line.balance} />,
    },
    {
      key: "actions",
      header: t("columns.actions"),
      hideHeader: true,
      align: "end",
      interactive: true,
      cell: (line) => <LineActions module={module} range={range} hrefOf={hrefOf} line={line} />,
    },
  ];

  return (
    <TablePanel
      title={t("title")}
      filter={<PeriodFilter range={range} hrefOf={hrefOf} />}
      action={<StatementPdf load={loadPdf} />}
    >
      <DataTable
        columns={columns}
        rows={statement.lines}
        rowKey={(line) => line.id}
        empty={t("empty")}
      />
    </TablePanel>
  );
}
