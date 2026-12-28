import { useCallback } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { FilterMenu } from "@/components/ui/FilterMenu";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { DelayedSearchField } from "@/components/ui/SearchField";
import { TablePanel } from "@/components/ui/TablePanel";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { notFound, tryLoad } from "@/lib/api/client";
import { parsePageNumber } from "@/lib/api/pagination";
import { noFilters } from "@/lib/filters";
import { formatCount, formatMoney } from "@/lib/format";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { SUPPLIERS_HREF, supplierHref, suppliersProjectHref } from "@/lib/routes";
import { SupplierForm } from "./SupplierForm";
import { BalanceAmount, BalanceStatusBadge, useResourceList } from "./SupplierParts";
import { balanceStatuses, isBalanceStatus } from "./suppliers";
import type { BalanceStatus, Supplier } from "./suppliers";
import { getResourceChoices, getSupplierPage } from "./suppliersApi";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

function statusFrom(value: string | null): BalanceStatus | undefined {
  return value !== null && isBalanceStatus(value) ? value : undefined;
}

export async function suppliersProjectLoader({ params: route, request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim();
  const status = statusFrom(params.get("status"));
  const page = parsePageNumber(params.get("page"));
  const creating = params.get("new") === "1";
  const projects = await getProjects();
  const project = findProject(projects, route.project ?? "") ?? notFound();
  const [suppliers, resources] = await Promise.all([
    getSupplierPage({ project: project.id, search: query, status }, page),
    creating ? tryLoad(() => getResourceChoices(project.id)) : undefined,
  ]);

  return {
    project,
    hasOtherProjects: projects.filter(isInService).length > 1,
    query,
    status,
    page,
    suppliers,
    creating,
    resources: resources?.ok === true ? resources.data : undefined,
  };
}

function SupplierTable({
  suppliers,
  filtered,
}: {
  suppliers: readonly Supplier[];
  filtered: boolean;
}) {
  const t = useTranslations("suppliers");
  const locale = useLocale();
  const resourceList = useResourceList();
  const money = (amount: number) => formatMoney(amount, locale);
  const columns: DataColumn<Supplier>[] = [
    {
      key: "name",
      width: "16%",
      header: t("fields.name"),
      rowLink: true,
      className: "text-ink font-bold",
      cell: (supplier) => <span dir="auto">{supplier.name}</span>,
    },
    {
      key: "phone",
      width: "16%",
      header: t("fields.phone"),
      className: "text-ink font-semibold whitespace-nowrap",
      cell: (supplier) => (supplier.phone === "" ? "—" : <span dir="ltr">{supplier.phone}</span>),
    },
    {
      key: "resources",
      width: "21%",
      header: t("fields.resources"),
      className: "text-ink-muted font-semibold",
      cell: (supplier) => resourceList(supplier.resources),
    },
    {
      key: "paid",
      width: "11.5%",
      header: t("fields.paid"),
      align: "end",
      className: "text-ink font-semibold whitespace-nowrap",
      cell: (supplier) => money(supplier.paid),
    },
    {
      key: "delivered",
      width: "11.5%",
      header: t("fields.delivered"),
      align: "end",
      className: "text-ink font-semibold whitespace-nowrap",
      cell: (supplier) => money(supplier.delivered),
    },
    {
      key: "balance",
      width: "11.5%",
      header: t("fields.balance"),
      align: "end",
      className: "text-ink font-bold whitespace-nowrap",
      cell: (supplier) => <BalanceAmount balance={supplier.balance} />,
    },
    {
      key: "status",
      width: "12.5%",
      header: t("fields.status"),
      cell: (supplier) => <BalanceStatusBadge balance={supplier.balance} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      minWidth="60rem"
      rows={suppliers}
      rowKey={(supplier) => supplier.id}
      empty={filtered ? t("noResults") : t("empty")}
      rowLink={(supplier) => ({ href: supplierHref(supplier.id) })}
    />
  );
}

export function SuppliersProjectScreen() {
  const { project, hasOtherProjects, query, status, page, suppliers, creating, resources } =
    useLoaderData<typeof suppliersProjectLoader>();
  const t = useTranslations("suppliers");
  const common = useTranslations("common");
  const locale = useLocale();
  const can = useCan();
  const replace = useReplace();
  const listHref = (params: { query?: string; status?: string; page?: number; create?: boolean }) =>
    suppliersProjectHref(project.id, params);
  const { close } = useRouteDrawer(listHref({ query, status, page }));
  const { pageCount } = suppliers;
  const hrefOf = (params: { query?: string; page?: number }) =>
    listHref({ query, status, ...params });
  const searchHref = useCallback(
    (search: string) => suppliersProjectHref(project.id, { query: search, status }),
    [project.id, status],
  );

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: SUPPLIERS_HREF } : {})}
      backLabel={common("back")}
      title={common("projectTitle", { name: project.name })}
      stats={[{ label: t("supplierCount"), value: formatCount(suppliers.total, locale) }]}
      action={
        can("suppliers", "add") ? (
          <ButtonLink href={listHref({ query, status, page, create: true })} variant="primary">
            <Icon name="plus" />
            {t("new")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel
        title={t("listTitle")}
        search={{
          field: (
            <DelayedSearchField
              id="supplier-search"
              label={common("search")}
              placeholder={t("searchPlaceholder")}
              query={query}
              hrefFor={searchHref}
            />
          ),
        }}
        filter={
          <FilterMenu
            groups={[
              {
                key: "status",
                label: t("fields.status"),
                single: true,
                options: balanceStatuses.map((value) => ({ value, label: t(`status.${value}`) })),
              },
            ]}
            state={{
              ...noFilters,
              selection: { status: status === undefined ? [] : [status] },
            }}
            onApply={(filters) =>
              replace(listHref({ query, status: filters.selection.status?.[0] }))
            }
          />
        }
      >
        <SupplierTable
          suppliers={suppliers.items}
          filtered={query !== "" || status !== undefined}
        />

        {pageCount > 1 ? (
          <Pagination
            summary={common("pageOf", {
              page: formatCount(page, locale),
              count: formatCount(pageCount, locale),
            })}
            previousLabel={common("previousPage")}
            nextLabel={common("nextPage")}
            previousHref={page > 1 ? hrefOf({ query, page: page - 1 }) : undefined}
            nextHref={page < pageCount ? hrefOf({ query, page: page + 1 }) : undefined}
          />
        ) : null}
      </TablePanel>

      <Drawer
        open={creating && can("suppliers", "add")}
        title={t("form.newTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <SupplierForm
          supplier={undefined}
          resources={resources}
          onSaved={(id) => replace(supplierHref(id))}
          onCancel={close}
        />
      </Drawer>
    </PageLayout>
  );
}

export function SuppliersProjectSkeleton() {
  return (
    <>
      <SkeletonHeader back stats={1}>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={5} search />
    </>
  );
}
