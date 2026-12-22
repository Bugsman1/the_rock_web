import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ActionLink } from "@/components/ui/ActionLink";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DataTable } from "@/components/ui/DataTable";
import { FilterMenu, useFilters } from "@/components/ui/FilterMenu";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { notFound, tryLoad } from "@/lib/api/client";
import { getCustomer } from "@/lib/customersApi";
import { formatMoney } from "@/lib/format";
import { customerHref, customersProjectHref, customerStatementHref } from "@/lib/routes";
import { debtActions, debtFilterFields, debtStatuses, isDebtAction } from "./debts";
import type { DebtAction, DebtBalance } from "./debts";
import { LossesTable } from "./CustomerLosses";
import { getCustomerLosses, getDebtBalances, getDebtHistory } from "./debtsApi";
import { DebtActionForm, DebtDetails, DebtStatusBadge } from "./DebtDetails";
import { NewDebtForm } from "./DebtForms";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

export async function customerLoader({ params, request }: LoaderFunctionArgs) {
  const customer = await getCustomer(params.customer ?? "");

  if (customer === undefined) {
    notFound();
  }

  const search = new URL(request.url).searchParams;
  const [balances, losses] = await Promise.all([
    getDebtBalances(customer.id),
    tryLoad(() => getCustomerLosses(customer.id)),
  ]);
  const opened = balances.find((balance) => balance.project === search.get("project"));
  const action = search.get("action");
  const chosen =
    opened !== undefined && isDebtAction(action) && debtActions(opened).includes(action)
      ? action
      : undefined;

  return {
    customer,
    balances,
    losses: losses.ok ? losses.data : undefined,
    acting:
      opened === undefined || chosen === undefined
        ? undefined
        : { balance: opened, action: chosen },
    viewing:
      opened === undefined || chosen !== undefined
        ? undefined
        : { balance: opened, history: await getDebtHistory(customer.id, opened.project) },
    adding: search.get("new") === "1",
  };
}

const actionIcons: Record<DebtAction, IconName> = {
  add: "plus",
  decrease: "minus",
  payOff: "circle-check",
};

type DebtTableProps = {
  customerId: string;
  balances: readonly DebtBalance[];
  canChange: boolean;
};

function DebtTable({ customerId, balances, canChange }: DebtTableProps) {
  const t = useTranslations("customers.debts");
  const common = useTranslations("common");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const filters = useFilters(debtFilterFields);
  const shown = balances.filter(filters.matches);
  const columns: DataColumn<DebtBalance>[] = [
    {
      key: "project",
      header: t("columns.project"),
      rowLink: true,
      className: "text-ink font-bold",
      cell: (balance) => <span dir="auto">{balance.projectName}</span>,
    },
    {
      key: "total",
      header: t("columns.total"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (balance) => money(balance.total),
    },
    {
      key: "paid",
      header: t("columns.paid"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (balance) => money(balance.paid),
    },
    {
      key: "remaining",
      header: t("columns.remaining"),
      align: "end",
      className: "text-ink font-bold",
      cell: (balance) => money(balance.remaining),
    },
    {
      key: "status",
      header: t("columns.status"),
      cell: (balance) => <DebtStatusBadge status={balance.status} />,
    },
  ];

  if (canChange) {
    columns.push({
      key: "actions",
      header: t("columns.actions"),
      align: "center",
      interactive: true,
      cell: (balance) => (
        <div className="flex flex-wrap justify-center gap-2">
          {debtActions(balance).map((action) => (
            <ActionLink
              key={action}
              href={customerHref(customerId, { project: balance.project, action })}
              icon={actionIcons[action]}
              ariaLabel={t("actions.label", {
                action: t(`actions.${action}`),
                project: balance.projectName,
              })}
            >
              {t(`actions.${action}`)}
            </ActionLink>
          ))}
        </div>
      ),
    });
  }

  return (
    <TablePanel
      title={t("title")}
      filter={
        <FilterMenu
          groups={[
            {
              key: "status",
              label: t("columns.status"),
              options: debtStatuses.map((value) => ({ value, label: t(`status.${value}`) })),
            },
          ]}
          {...filters.menu}
        />
      }
    >
      <DataTable
        columns={columns}
        rows={shown}
        rowKey={(balance) => balance.project}
        empty={balances.length === 0 ? t("empty") : common("noMatch")}
        rowLink={(balance) => ({ href: customerHref(customerId, { project: balance.project }) })}
      />
    </TablePanel>
  );
}

export function CustomerScreen() {
  const { customer, balances, losses, acting, viewing, adding } =
    useLoaderData<typeof customerLoader>();
  const t = useTranslations("customers.debts");
  const statement = useTranslations("customers.statement");
  const common = useTranslations("common");
  const { close } = useRouteDrawer(customerHref(customer.id));
  const canAdd = useCan()("debts", "add");

  return (
    <PageLayout
      backHref={customersProjectHref(customer.project)}
      backLabel={common("back")}
      title={customer.name}
      description={<bdi dir="ltr">{customer.phone}</bdi>}
      action={
        <>
          {canAdd ? (
            <ButtonLink href={customerHref(customer.id, { addDebt: true })} variant="primary">
              <Icon name="plus" />
              {t("add")}
            </ButtonLink>
          ) : null}
          <ButtonLink href={customerStatementHref(customer.id)} variant="secondary">
            <Icon name="receipt" />
            {statement("open")}
          </ButtonLink>
        </>
      }
    >
      <DebtTable customerId={customer.id} balances={balances} canChange={canAdd} />
      {losses === undefined ? null : <LossesTable report={losses} />}

      <Drawer
        open={viewing !== undefined}
        wide
        title={viewing?.balance.projectName ?? ""}
        closeLabel={common("close")}
        onClose={close}
      >
        {viewing === undefined ? null : (
          <DebtDetails
            key={viewing.balance.project}
            balance={viewing.balance}
            history={viewing.history}
          />
        )}
      </Drawer>

      <Drawer
        open={acting !== undefined && canAdd}
        title={acting === undefined ? "" : t(`form.${acting.action}Title`)}
        closeLabel={common("close")}
        onClose={close}
      >
        {acting === undefined ? null : (
          <DebtActionForm
            key={`${acting.balance.project}-${acting.action}`}
            customerId={customer.id}
            balance={acting.balance}
            action={acting.action}
            onDone={close}
          />
        )}
      </Drawer>

      <Drawer
        open={adding && canAdd}
        title={t("form.newTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <NewDebtForm
          customerId={customer.id}
          project={customer.project}
          onSaved={close}
          onCancel={close}
        />
      </Drawer>
    </PageLayout>
  );
}

export function CustomerSkeleton() {
  return (
    <>
      <SkeletonHeader back description>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={5} />
    </>
  );
}
