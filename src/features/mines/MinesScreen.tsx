import { useState } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { BalanceAmount } from "@/components/account/AccountStatement";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { TablePanel } from "@/components/ui/TablePanel";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { useCan } from "@/lib/accessContext";
import { formatMoney } from "@/lib/format";
import { NEW_MINE_HREF, MINES_HREF, mineHref } from "@/lib/routes";
import { matchesSearch } from "@/lib/search";
import { MineForm } from "./MineForm";
import { coordinatesOf } from "./mines";
import type { Mine } from "./mines";
import { getMines } from "./minesApi";

export async function minesLoader({ request }: LoaderFunctionArgs) {
  return {
    mines: await getMines(),
    creating: new URL(request.url).searchParams.get("add") === "1",
  };
}

function MinesTable({ mines, query }: { mines: readonly Mine[]; query: string }) {
  const t = useTranslations("mines");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const shown = mines.filter((mine) => matchesSearch({ texts: [mine.name], phone: "" }, query));
  const columns: DataColumn<Mine>[] = [
    {
      key: "name",
      header: t("fields.name"),
      rowLink: true,
      className: "text-ink font-bold",
      cell: (mine) => <span dir="auto">{mine.name}</span>,
    },
    {
      key: "coordinates",
      header: t("fields.coordinates"),
      className: "text-ink-muted font-semibold",
      cell: (mine) => <bdi dir="ltr">{coordinatesOf(mine)}</bdi>,
    },
    {
      key: "income",
      header: t("fields.income"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (mine) => money(mine.income),
    },
    {
      key: "expense",
      header: t("fields.expense"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (mine) => money(mine.expense),
    },
    {
      key: "balance",
      header: t("fields.balance"),
      align: "end",
      className: "text-ink font-bold",
      cell: (mine) => <BalanceAmount amount={mine.balance} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={shown}
      rowKey={(mine) => mine.id}
      empty={mines.length === 0 ? t("empty") : t("noResults")}
      rowLink={(mine) => ({ href: mineHref(mine.id), label: t("open", { name: mine.name }) })}
    />
  );
}

export function MinesScreen() {
  const { mines, creating } = useLoaderData<typeof minesLoader>();
  const t = useTranslations("mines");
  const common = useTranslations("common");
  const can = useCan();
  const { close } = useRouteDrawer(MINES_HREF);
  const [query, setQuery] = useState("");

  return (
    <PageLayout
      backLabel={common("back")}
      title={t("title")}
      action={
        can("mines", "add") ? (
          <ButtonLink href={NEW_MINE_HREF} variant="primary">
            <Icon name="plus" />
            {t("new")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel
        title={t("listTitle")}
        search={{
          label: common("searchIn", { list: t("listTitle") }),
          placeholder: common("searchList"),
          value: query,
          onChange: setQuery,
        }}
      >
        <MinesTable mines={mines} query={query} />
      </TablePanel>

      <Drawer
        open={creating && can("mines", "add")}
        title={t("form.newTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <MineForm mine={undefined} onSaved={close} onCancel={close} />
      </Drawer>
    </PageLayout>
  );
}

export function MinesSkeleton() {
  return (
    <>
      <SkeletonHeader>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={5} />
    </>
  );
}
