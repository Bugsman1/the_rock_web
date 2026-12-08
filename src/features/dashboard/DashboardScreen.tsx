import { useState } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ActionButton } from "@/components/ui/ActionLink";
import { DateField } from "@/components/ui/DateField";
import { PageTitle } from "@/components/ui/PageHeader";
import { PdfPreviewDialog, usePdfPreview } from "@/components/ui/PdfPreview";
import { Select } from "@/components/ui/Select";
import { isLocale } from "@/i18n/locales";
import { useReplace } from "@/i18n/navigation";
import { isIsoDate, todayAsInputValue } from "@/lib/datetime";
import { formatDate } from "@/lib/format";
import { dashboardHref } from "@/lib/routes";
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
    return { date: today.date, choices, project, figures: undefined, attention: [] };
  }

  const attention = await getAttention(project.id);
  const ofProject = (row: { project: number }) => String(row.project) === project.id;
  const projectToday = today.projects.find(ofProject);
  const projectAttention = attention.projects.find(ofProject);

  return {
    date: today.date,
    choices,
    project,
    figures: projectToday === undefined ? undefined : todayFromApi(today.date, projectToday),
    attention:
      projectAttention === undefined
        ? []
        : attentionFromApi(projectAttention, attention.long_grinding_hours),
  };
}

function TodayReportButton({ project, date }: { project: string; date: string }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { loading, failed, preview, open, close } = usePdfPreview((language) =>
    getTodayReport(project, date, language, t("reportFileName")),
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <ActionButton
        icon="file-type-pdf"
        busy={loading}
        onClick={() => {
          if (isLocale(locale)) void open(locale);
        }}
      >
        {t("report")}
      </ActionButton>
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
  const { date, choices, project, figures, attention } = useLoaderData<typeof dashboardLoader>();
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
      ) : (
        <>
          <AttentionList project={project.id} items={attention} />
          {figures === undefined ? null : <TodayFigures figures={figures} />}
        </>
      )}
    </div>
  );
}
