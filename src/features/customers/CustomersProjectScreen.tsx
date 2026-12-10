import { useCallback } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { PageLayout } from "@/components/ui/PageHeader";
import { CustomerForm } from "@/components/customers/CustomerForm";
import { ActionLink } from "@/components/ui/ActionLink";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { Pagination } from "@/components/ui/Pagination";
import { DelayedSearchField } from "@/components/ui/SearchField";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { PAGE_SIZE, parsePageNumber } from "@/lib/api/pagination";
import type { Customer } from "@/lib/customers";
import { getCustomer, getCustomerPage } from "@/lib/customersApi";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import { notFound } from "@/lib/api/client";
import { findProject, isInService } from "@/lib/projects";
import type { Project } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { CUSTOMERS_HREF, customerHref, customersProjectHref } from "@/lib/routes";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

export async function customersProjectLoader({ params, request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const query = (search.get("q") ?? "").trim();
  const page = parsePageNumber(search.get("page"));
  const projects = await getProjects();
  const project = findProject(projects, params.project ?? "") ?? notFound();
  const editId = search.get("edit");
  const [customers, editing] = await Promise.all([
    getCustomerPage(query, page, PAGE_SIZE, project.id),
    editId === null ? undefined : getCustomer(editId),
  ]);

  return {
    project,
    query,
    page,
    customers,
    editing,
    creating: search.get("new") === "1",
    hasOtherProjects: projects.filter(isInService).length > 1,
  };
}

type CustomerTableProps = {
  project: Project;
  customers: readonly Customer[];
  query: string;
  page: number;
};

function CustomerTable({ project, customers, query, page }: CustomerTableProps) {
  const t = useTranslations("customers");
  const locale = useLocale();
  const can = useCan();
  const canEdit = can("customers", "edit");
  const canOpen = can("debts", "view");
  const columns: DataColumn<Customer>[] = [
    {
      key: "name",
      header: t("fields.name"),
      rowLink: true,
      className: "text-ink font-bold",
      cell: (customer) => <span dir="auto">{customer.name}</span>,
    },
    {
      key: "phone",
      header: t("fields.phone"),
      className: "text-ink font-semibold",
      cell: (customer) => <span dir="ltr">{customer.phone}</span>,
    },
    {
      key: "addedAt",
      header: t("fields.addedAt"),
      className: "text-ink-muted font-semibold",
      cell: (customer) => formatDate(customer.addedAt, locale),
    },
  ];

  if (canOpen) {
    columns.push({
      key: "debt",
      header: t("fields.debt"),
      align: "end",
      className: "text-ink font-bold",
      cell: (customer) => (customer.debt === undefined ? "—" : formatMoney(customer.debt, locale)),
    });
  }

  if (canEdit) {
    columns.push({
      key: "action",
      header: t("fields.action"),
      hideHeader: true,
      align: "end",
      interactive: true,
      cell: (customer) => (
        <ActionLink
          href={customersProjectHref(project.id, { query, page, edit: customer.id })}
          icon="pencil"
          ariaLabel={t("editLabel", { name: customer.name })}
        >
          {t("edit")}
        </ActionLink>
      ),
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={customers}
      rowKey={(customer) => customer.id}
      empty={query === "" ? t("empty") : t("noResults")}
      {...(canOpen
        ? { rowLink: (customer: Customer) => ({ href: customerHref(customer.id) }) }
        : {})}
    />
  );
}

function CustomerSearch({ project, query }: { project: Project; query: string }) {
  const t = useTranslations("customers");
  const common = useTranslations("common");
  const searchHref = useCallback(
    (next: string) => customersProjectHref(project.id, { query: next }),
    [project.id],
  );

  return (
    <DelayedSearchField
      id="customer-search"
      label={common("search")}
      placeholder={t("searchPlaceholder")}
      query={query}
      hrefFor={searchHref}
    />
  );
}

export function CustomersProjectScreen() {
  const { project, query, page, customers, editing, creating, hasOtherProjects } =
    useLoaderData<typeof customersProjectLoader>();
  const t = useTranslations("customers");
  const common = useTranslations("common");
  const locale = useLocale();
  const listHref = (params: { page?: number; create?: boolean } = {}) =>
    customersProjectHref(project.id, { query, page, ...params });
  const { close } = useRouteDrawer(listHref());
  const can = useCan();
  const { pageCount } = customers;
  const adding = creating && can("customers", "add");
  const editingAllowed = editing !== undefined && can("customers", "edit");

  return (
    <PageLayout
      {...(hasOtherProjects ? { backHref: CUSTOMERS_HREF } : {})}
      backLabel={common("back")}
      title={common("projectTitle", { name: project.name })}
      stats={[{ label: t("customerCount"), value: formatCount(customers.total, locale) }]}
      action={
        can("customers", "add") ? (
          <ButtonLink href={listHref({ create: true })} variant="primary">
            <Icon name="plus" />
            {t("new")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel
        title={t("listTitle")}
        search={{ field: <CustomerSearch project={project} query={query} /> }}
      >
        <CustomerTable project={project} customers={customers.items} query={query} page={page} />

        {pageCount > 1 ? (
          <Pagination
            summary={common("pageOf", {
              page: formatCount(page, locale),
              count: formatCount(pageCount, locale),
            })}
            previousLabel={common("previousPage")}
            nextLabel={common("nextPage")}
            previousHref={page > 1 ? listHref({ page: page - 1 }) : undefined}
            nextHref={page < pageCount ? listHref({ page: page + 1 }) : undefined}
          />
        ) : null}
      </TablePanel>

      <Drawer
        open={adding || editingAllowed}
        title={adding ? t("form.newTitle") : t("form.title")}
        closeLabel={common("close")}
        onClose={close}
      >
        <CustomerForm
          key={editing?.id ?? "new"}
          project={project.id}
          customer={adding ? undefined : editing}
          onCancel={close}
          onSaved={close}
        />
      </Drawer>
    </PageLayout>
  );
}

export function CustomersProjectSkeleton() {
  return (
    <>
      <SkeletonHeader back stats={1}>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={4} search />
    </>
  );
}
