import { useState } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { buttonClasses } from "@/components/ui/buttonClasses";
import { DateField } from "@/components/ui/DateField";
import { Icon } from "@/components/ui/Icon";
import {
  LoadingDots,
  SkeletonBar,
  SkeletonPanel,
  SkeletonStats,
  SkeletonTable,
} from "@/components/ui/LoadingDots";
import { PageTitle } from "@/components/ui/PageHeader";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import { Select } from "@/components/ui/Select";
import { isLocale } from "@/i18n/locales";
import { useReplace } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isIsoDate, todayAsInputValue } from "@/lib/datetime";
import { formatDate } from "@/lib/format";
import { dashboardHref } from "@/lib/routes";
import { tryLoad } from "@/lib/api/client";
import { findProject } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { AttentionList } from "./AttentionList";
import {
  attentionFromApi,
  chosenDay,
  chosenProject,
  projectChoices,
  todayFromApi,
} from "./dashboard";
import { getAttention, getToday, getTodayReport } from "./dashboardApi";
import { TodayFigures } from "./TodayFigures";

export async function dashboardLoader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const day = chosenDay(search.get("date"), todayAsInputValue());
  const today = await getToday(day);
  const choices = projectChoices(today);
  const project = chosenProject(choices, search.get("project"));

  if (project === undefined) {
    return {
      date: today.date,
      choices,
      project,
      showParks: false,
      figures: undefined,
      attention: [],
    };
  }

  const attention = await getAttention(project.id);
  const ofProject = (row: { project: number }) => String(row.project) === project.id;
  const projectToday = today.projects.find(ofProject);
  const projectAttention = attention.projects.find(ofProject);

  // Only a project with unloading parks shows their cash.
  const projects = projectToday?.cash === undefined ? undefined : await tryLoad(getProjects);

  return {
    date: today.date,
    choices,
    project,
    showParks:
      projects?.ok === true && findProject(projects.data, project.id)?.hasUnloadingParks === true,
    figures: projectToday === undefined ? undefined : todayFromApi(today.date, projectToday),
    attention:
      projectAttention === undefined
        ? []
        : attentionFromApi(projectAttention, attention.long_grinding_hours),
  };
}

function TodayReportButton({ project, date }: { project: string; date: string }) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview((language) =>
    getTodayReport(project, date, language, t("reportFileName")),
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        aria-disabled={loading || undefined}
        onClick={() => {
          if (!loading && isLocale(locale)) void open(locale);
        }}
        className={cn(buttonClasses("primary", "auto"), "h-12")}
      >
        {loading ? (
          <LoadingDots label={common("loading")} compact />
        ) : (
          <>
            <Icon name="file-type-pdf" className="h-5 w-5" />
            {t("report")}
          </>
        )}
      </button>
      {failed ? (
        <span role="alert" className="text-danger-700 text-[12px] font-semibold">
          {t("reportFailed")}
        </span>
      ) : null}
      <PdfPreviewDialog preview={preview} title={t("reportTitle")} onClose={close} />
    </div>
  );
}

function DayField({ project, date }: { project: string; date: string }) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const replace = useReplace();
  const [typed, setTyped] = useState(date);
  const today = todayAsInputValue();
  const later = isIsoDate(typed) && typed > today;

  return (
    <div className="w-44">
      <DateField
        id="dashboard-day"
        label={t("day")}
        pickerLabel={common("openCalendar")}
        placeholder={common("datePlaceholder")}
        value={typed}
        error={later ? t("dayLater") : undefined}
        onChange={(value) => {
          setTyped(value);

          if (chosenDay(value, today) !== undefined && value !== date) {
            replace(dashboardHref({ project, date: value }));
          }
        }}
      />
    </div>
  );
}

export function DashboardScreen() {
  const { date, choices, project, showParks, figures, attention } =
    useLoaderData<typeof dashboardLoader>();
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const locale = useLocale();
  const replace = useReplace();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <PageTitle>{t("title")}</PageTitle>
          <p className="text-ink-muted text-sm font-semibold">{formatDate(date, locale)}</p>
        </div>

        {project === undefined ? null : (
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-64">
              <Select
                id="dashboard-project"
                label={common("project")}
                value={project.id}
                options={choices.map((choice) => ({ value: choice.id, label: choice.name }))}
                onChange={(event) => replace(dashboardHref({ project: event.target.value, date }))}
              />
            </div>
            <DayField key={date} project={project.id} date={date} />
            <TodayReportButton project={project.id} date={date} />
          </div>
        )}
      </div>

      {project === undefined ? (
        <p className="text-ink-muted text-sm font-semibold">{t("noProjects")}</p>
      ) : figures === undefined ? (
        <AttentionList project={project.id} items={attention} />
      ) : (
        <TodayFigures
          project={project.id}
          figures={figures}
          showParks={showParks}
          attention={<AttentionList project={project.id} items={attention} />}
        />
      )}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <SkeletonBar className="h-8 w-56" />
          <SkeletonBar className="h-4 w-40" />
        </div>
        <div className="flex flex-wrap gap-3">
          <SkeletonBar className="h-12 w-64" />
          <SkeletonBar className="h-12 w-44" />
          <SkeletonBar className="h-12 w-40" />
        </div>
      </div>
      <SkeletonPanel className="flex flex-col gap-5 p-5">
        <SkeletonBar className="h-9 w-48" />
        <div className="grid gap-4 md:grid-cols-3">
          <SkeletonBar className="h-24" />
          <SkeletonBar className="h-24" />
          <SkeletonBar className="h-24" />
        </div>
        <SkeletonStats count={5} className="sm:grid-cols-3 lg:grid-cols-5" />
      </SkeletonPanel>
      <SkeletonTable rows={3} columns={1} />
      <div className="grid gap-5 xl:grid-cols-5">
        <SkeletonPanel className="flex flex-col gap-5 p-5 xl:col-span-3">
          <SkeletonBar className="h-9 w-48" />
          <SkeletonStats count={4} />
        </SkeletonPanel>
        <SkeletonPanel className="flex flex-col gap-5 p-5 xl:col-span-2">
          <SkeletonBar className="h-9 w-40" />
          <SkeletonStats count={2} className="grid-cols-1" />
        </SkeletonPanel>
      </div>
    </>
  );
}
