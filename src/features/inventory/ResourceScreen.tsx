import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { useResourceName } from "@/components/resources/useResourceName";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DetailCard } from "@/components/ui/Cards";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TablePanel } from "@/components/ui/TablePanel";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { notFound } from "@/lib/api/client";
import { parsePageNumber } from "@/lib/api/pagination";
import { formatCount, formatQuantity } from "@/lib/format";
import { isRecordId } from "@/lib/projects";
import { inventoryProjectHref, resourceActions, resourceHref } from "@/lib/routes";
import type { ResourceAction } from "@/lib/routes";
import { ResourceChangeForm } from "./InventoryForms";
import { HistoryTable } from "./ResourceHistoryTable";
import {
  deleteResource,
  getResource,
  getResourceHistory,
  getUnpaidPurchases,
} from "./resourcesApi";
import { PayPurchaseForm, UnpaidPurchases } from "./UnpaidPurchases";
import {
  SkeletonActions,
  SkeletonDetails,
  SkeletonHeader,
  SkeletonTable,
} from "@/components/ui/LoadingDots";

function resourceActionOf(value: string | null): ResourceAction | undefined {
  return resourceActions.find((action) => action === value);
}

export async function resourceLoader({ params, request }: LoaderFunctionArgs) {
  const resourceId = params.resource ?? "";

  if (!isRecordId(resourceId)) {
    notFound();
  }

  const search = new URL(request.url).searchParams;
  const page = parsePageNumber(search.get("page"));
  const action = resourceActionOf(search.get("action"));
  const pay = search.get("pay");
  const [resource, history, purchases] = await Promise.all([
    getResource(resourceId),
    getResourceHistory(resourceId, page),
    getUnpaidPurchases(resourceId),
  ]);
  return {
    resource: resource ?? notFound(),
    history,
    purchases,
    page,
    action,
    paying: purchases.find((purchase) => purchase.id === pay),
  };
}

export function ResourceScreen() {
  const { resource, history, purchases, page, action, paying } =
    useLoaderData<typeof resourceLoader>();
  const t = useTranslations("inventory");
  const resourceName = useResourceName();
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const replace = useReplace();
  const { close } = useRouteDrawer(resourceHref(resource.id, { page }));
  const can = useCan();
  const canChange = can("inventory", "add");
  const canDelete = can("inventory", "delete");
  const allowedAction = canChange && action !== "delete" ? action : undefined;
  const allowedPaying = canChange ? paying : undefined;
  const label = resourceName(resource);

  return (
    <PageLayout
      backHref={inventoryProjectHref(resource.project)}
      backLabel={common("back")}
      title={label}
      description={resource.isRefiningMaterial ? t("material.hint") : undefined}
      action={
        <>
          {canChange ? (
            <>
              <ButtonLink
                href={resourceHref(resource.id, { page, action: "increase" })}
                variant="primary"
              >
                <Icon name="plus" />
                {t("increase")}
              </ButtonLink>
              <ButtonLink
                href={resourceHref(resource.id, { page, action: "decrease" })}
                variant="secondary"
              >
                <Icon name="minus" />
                {t("decrease")}
              </ButtonLink>
            </>
          ) : null}
          {canDelete ? (
            <ButtonLink
              href={resourceHref(resource.id, { page, action: "delete" })}
              variant="secondary"
            >
              <Icon name="trash" />
              {t("delete")}
            </ButtonLink>
          ) : null}
        </>
      }
    >
      <DetailCard
        items={[
          {
            label: t("fields.currentQuantity"),
            value: formatQuantity(resource.currentQuantity, locale),
          },
          {
            label: t("fields.initialQuantity"),
            value: formatQuantity(resource.initialQuantity, locale),
          },
          { label: t("fields.project"), value: resource.projectName },
          {
            label: t("fields.suppliers"),
            value:
              resource.suppliers.length === 0
                ? "—"
                : resource.suppliers.map((supplier) => supplier.name).join(" · "),
          },
        ]}
      />

      <UnpaidPurchases
        purchases={purchases}
        payHref={
          canChange
            ? (purchase) => resourceHref(resource.id, { page, pay: purchase.id })
            : undefined
        }
      />

      <TablePanel title={t("historyListTitle")}>
        <HistoryTable changes={history.items} showsLoss={resource.kind === "mercury"} />

        {history.pageCount > 1 ? (
          <Pagination
            summary={common("pageOf", {
              page: formatCount(page, locale),
              count: formatCount(history.pageCount, locale),
            })}
            previousLabel={common("previousPage")}
            nextLabel={common("nextPage")}
            previousHref={page > 1 ? resourceHref(resource.id, { page: page - 1 }) : undefined}
            nextHref={
              page < history.pageCount ? resourceHref(resource.id, { page: page + 1 }) : undefined
            }
          />
        ) : null}
      </TablePanel>

      <Drawer
        open={allowedAction !== undefined}
        title={allowedAction === undefined ? "" : t(`form.${allowedAction}Title`, { name: label })}
        closeLabel={common("close")}
        onClose={close}
      >
        {allowedAction === undefined ? null : (
          <ResourceChangeForm
            key={allowedAction}
            resource={resource}
            type={allowedAction}
            onCancel={close}
            onSaved={close}
          />
        )}
      </Drawer>

      <DeleteDrawer
        open={action === "delete" && canDelete}
        title={t("remove.title")}
        question={t("remove.question", { name: label })}
        deletedMessage={toasts("resourceDeleted")}
        onDelete={() => deleteResource(resource.id)}
        onDeleted={() => replace(inventoryProjectHref(resource.project))}
        onClose={close}
      />

      <Drawer
        open={allowedPaying !== undefined}
        title={t("purchases.payTitle", { name: label })}
        closeLabel={common("close")}
        onClose={close}
      >
        {allowedPaying === undefined ? null : (
          <PayPurchaseForm
            key={allowedPaying.id}
            resourceId={resource.id}
            purchase={allowedPaying}
            onCancel={close}
            onSaved={close}
          />
        )}
      </Drawer>
    </PageLayout>
  );
}

export function ResourceSkeleton() {
  return (
    <>
      <SkeletonHeader back>
        <SkeletonActions count={2} />
      </SkeletonHeader>
      <SkeletonDetails count={6} />
      <SkeletonTable columns={5} />
    </>
  );
}
