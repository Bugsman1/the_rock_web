import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { parsePageNumber } from "@/lib/api/pagination";
import { formatCount } from "@/lib/format";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { SETTINGS_HREF, settingsReportsHref } from "@/lib/routes";
import { ReportScheduleForm } from "./ReportScheduleForm";
import {
  deleteReportSchedule,
  getReportDeliveryPage,
  getReportSchedules,
} from "./reportSchedulesApi";
import { DeliveryTable, ScheduleTable, scheduleLabel } from "./ReportTables";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";

export async function reportSchedulesLoader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const page = parsePageNumber(search.get("page"));
  const [schedules, deliveries, projects] = await Promise.all([
    getReportSchedules(),
    getReportDeliveryPage(page),
    getProjects(),
  ]);
  const byId = (id: string | null) => schedules.find((schedule) => schedule.id === id);

  return {
    page,
    schedules,
    deliveries,
    projects: projects.filter(isInService),
    creating: search.get("new") === "1",
    editing: byId(search.get("edit")),
    removing: byId(search.get("delete")),
  };
}

export function ReportSchedulesScreen() {
  const { page, schedules, deliveries, projects, creating, editing, removing } =
    useLoaderData<typeof reportSchedulesLoader>();
  const t = useTranslations("settings.reports");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const can = useCan();
  const { close } = useRouteDrawer(settingsReportsHref({ page }));
  const adding = creating && can("report_schedules", "add");
  const editingAllowed = editing !== undefined && can("report_schedules", "edit");
  const { pageCount } = deliveries;

  return (
    <PageLayout
      backHref={SETTINGS_HREF}
      backLabel={common("back")}
      title={t("title")}
      action={
        can("report_schedules", "add") ? (
          <ButtonLink href={settingsReportsHref({ page, create: true })} variant="primary">
            <Icon name="plus" />
            {t("new")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel title={t("listTitle")}>
        <ScheduleTable schedules={schedules} />
      </TablePanel>

      <TablePanel title={t("deliveries.title")}>
        <DeliveryTable deliveries={deliveries.items} />

        {pageCount > 1 ? (
          <Pagination
            summary={common("pageOf", {
              page: formatCount(page, locale),
              count: formatCount(pageCount, locale),
            })}
            previousLabel={common("previousPage")}
            nextLabel={common("nextPage")}
            previousHref={page > 1 ? settingsReportsHref({ page: page - 1 }) : undefined}
            nextHref={page < pageCount ? settingsReportsHref({ page: page + 1 }) : undefined}
          />
        ) : null}
      </TablePanel>

      <Drawer
        open={adding || editingAllowed}
        title={adding ? t("form.newTitle") : t("form.editTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <ReportScheduleForm
          key={adding ? "new" : (editing?.id ?? "none")}
          schedule={adding ? undefined : editing}
          projects={projects}
          onSaved={close}
          onCancel={close}
        />
      </Drawer>

      <DeleteDrawer
        key={removing?.id ?? "none"}
        open={removing !== undefined && can("report_schedules", "delete")}
        title={t("remove.title")}
        question={t("remove.question", {
          name: removing === undefined ? "" : scheduleLabel(removing),
        })}
        deletedMessage={toasts("reportScheduleDeleted")}
        onDelete={() =>
          removing === undefined
            ? Promise.resolve({ ok: false, reason: undefined })
            : deleteReportSchedule(removing.id)
        }
        onDeleted={close}
        onClose={close}
      />
    </PageLayout>
  );
}

export function ReportSchedulesSkeleton() {
  return (
    <>
      <SkeletonHeader back>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable rows={3} columns={8} />
      <SkeletonTable columns={6} />
    </>
  );
}
