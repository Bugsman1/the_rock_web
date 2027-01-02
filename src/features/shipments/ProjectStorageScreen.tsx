import { useCallback } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { OperationForm } from "@/components/grinding/OperationForm";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { TablePager, useTablePages } from "@/components/ui/Pagination";
import { DelayedSearchField } from "@/components/ui/SearchField";
import { TablePanel } from "@/components/ui/TablePanel";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { notFound } from "@/lib/api/client";
import { getCustomer } from "@/lib/customersApi";
import { nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { isFiltered, listQueryFromParams, listQueryParams } from "@/lib/filters";
import { formatCount } from "@/lib/format";
import { idleMachines, machinesFromGrinders } from "@/lib/grinding";
import { getGrindingOperations } from "@/lib/grindingApi";
import { findProject, isInService } from "@/lib/projects";
import { getGrinders, getProjects } from "@/lib/projectsApi";
import {
  millingProjectHref,
  newShipmentHref,
  SHIPMENTS_HREF,
  shipmentsHistoryHref,
  shipmentsProjectHref,
} from "@/lib/routes";
import { bagsToGrind } from "@/lib/shipments";
import { getShipmentPage, getShipments } from "@/lib/shipmentsApi";
import { getOperators } from "@/lib/users";
import { getStorageSummary } from "./shipmentsApi";
import { storageOf, storedStatuses } from "./shipmentStorage";
import { shipmentGroupChoices, shipmentListFilter } from "./shipmentHistory";
import { ClientQueueTable } from "./ClientQueueTable";
import { ShipmentFilterMenu } from "./ShipmentFilters";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

async function getGrindingChoices(project: string) {
  const [grinders, operators, running, shipments] = await Promise.all([
    getGrinders(project),
    getOperators(project, "grinding"),
    getGrindingOperations({ project, running: true }),
    getShipments({ project, statuses: storedStatuses, hasRemainingBags: true }),
  ]);

  return { idle: idleMachines(machinesFromGrinders(grinders), running), operators, shipments };
}

type GrindingChoices = Awaited<ReturnType<typeof getGrindingChoices>> & { shipment: string };

export async function projectStorageLoader({ params, request }: LoaderFunctionArgs) {
  const projects = await getProjects();
  const project = findProject(projects, params.project ?? "") ?? notFound();
  const search = new URL(request.url).searchParams;
  const grind = search.get("grind");
  const list = listQueryFromParams(search, shipmentGroupChoices(storedStatuses));
  const filter = shipmentListFilter(project.id, list, storedStatuses, "arrival_date");
  const [slice, storage, client, grinding] = await Promise.all([
    getShipmentPage(filter, 1),
    getStorageSummary(project.id),
    list.filters.client === "" ? undefined : getCustomer(list.filters.client),
    grind === null ? undefined : getGrindingChoices(project.id),
  ]);
  const choices: GrindingChoices | undefined =
    grinding === undefined || grind === null ? undefined : { ...grinding, shipment: grind };

  return {
    project,
    list,
    filter,
    slice,
    stored: storageOf(storage, project.id),
    clientName: client?.name,
    grinding: choices,
    onlyProject: projects.filter(isInService).length === 1,
  };
}

function StartGrindingDrawer({
  project,
  grinding,
  closeHref,
}: {
  project: { id: string; name: string };
  grinding: GrindingChoices | undefined;
  closeHref: string;
}) {
  const t = useTranslations("milling");
  const common = useTranslations("common");
  const replace = useReplace();
  const { close } = useRouteDrawer(closeHref);
  const now = new Date();

  return (
    <Drawer
      open={grinding !== undefined}
      title={t("operation.title")}
      closeLabel={common("close")}
      onClose={close}
    >
      {grinding === undefined ? null : (
        <OperationForm
          key={grinding.shipment}
          projectName={project.name}
          shipments={grinding.shipments.map((shipment) => ({
            id: shipment.id,
            shipmentNumber: shipment.shipmentNumber,
            client: shipment.customerName,
            bags: bagsToGrind(shipment),
            remainingBags: shipment.remainingBags,
            arrivedAt: shipment.arrivedAt,
          }))}
          idleMachines={grinding.idle}
          operators={grinding.operators}
          defaultShipmentNumber={grinding.shipment}
          defaultDate={todayAsInputValue(now)}
          defaultTime={nowAsTimeValue(now)}
          onCancel={close}
          onSaved={() => replace(millingProjectHref(project.id))}
        />
      )}
    </Drawer>
  );
}

export function ProjectStorageScreen() {
  const { project, list, filter, slice, stored, clientName, grinding, onlyProject } =
    useLoaderData<typeof projectStorageLoader>();
  const t = useTranslations("shipments");
  const history = useTranslations("shipments.history");
  const common = useTranslations("common");
  const locale = useLocale();
  const replace = useReplace();
  const canAdd = useCan()("shipments", "add");
  const canStart = useCan()("grinding", "add");
  const listParams = listQueryParams(list);
  const pages = useTablePages(slice.shipments, slice.total, filter, (page) =>
    getShipmentPage(filter, page).then((next) => next.shipments),
  );
  const searchHref = useCallback(
    (search: string) => shipmentsProjectHref(project.id, listQueryParams({ ...list, search })),
    [project.id, list],
  );

  return (
    <PageLayout
      title={project.name}
      backLabel={common("back")}
      {...(onlyProject ? {} : { backHref: SHIPMENTS_HREF })}
      action={
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={shipmentsHistoryHref(project.id)} variant="secondary">
            <Icon name="history" />
            {history("open")}
          </ButtonLink>
          <ShipmentFilterMenu
            statuses={storedStatuses}
            state={list.filters}
            clientName={clientName}
            project={project.id}
            onApply={(filters) =>
              replace(shipmentsProjectHref(project.id, listQueryParams({ ...list, filters })))
            }
          />
          {canAdd ? (
            <ButtonLink href={newShipmentHref(project.id)} variant="primary">
              <Icon name="plus" />
              {t("addNew")}
            </ButtonLink>
          ) : null}
        </div>
      }
      stats={[
        { label: t("clientsLabel"), value: formatCount(stored.customers, locale) },
        { label: t("bagsLabel"), value: formatCount(stored.bags, locale) },
      ]}
    >
      <TablePanel
        title={t("project.queueTitle")}
        search={{
          field: (
            <DelayedSearchField
              id="storage-search"
              label={common("searchIn", { list: t("project.queueTitle") })}
              placeholder={common("searchList")}
              query={list.search}
              hrefFor={searchHref}
            />
          ),
        }}
      >
        <ClientQueueTable
          project={project.id}
          shipments={pages.rows}
          firstPosition={pages.offset + 1}
          listParams={listParams}
          filtered={isFiltered(list)}
          showPark={project.hasUnloadingParks === true}
        />
        <TablePager control={pages} />
      </TablePanel>

      <StartGrindingDrawer
        project={project}
        grinding={canStart ? grinding : undefined}
        closeHref={shipmentsProjectHref(project.id, listParams)}
      />
    </PageLayout>
  );
}

export function ProjectStorageSkeleton() {
  return (
    <>
      <SkeletonHeader back>
        <SkeletonActions count={2} />
      </SkeletonHeader>
      <SkeletonTable columns={5} search />
    </>
  );
}
