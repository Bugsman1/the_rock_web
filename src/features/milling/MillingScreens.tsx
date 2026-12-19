import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, KpiTile, LinkCard, StatGrid } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { millingProjectHref } from "@/lib/routes";
import type { MachineStatus } from "@/lib/grinding";
import { combineSummaries, isBacklogged, millingOf } from "./milling";
import type { MillingSummary } from "./milling";
import { getMillingSummary } from "./millingApi";
import {
  SkeletonBar,
  SkeletonCards,
  SkeletonHeader,
  SkeletonKpis,
  SkeletonStats,
} from "@/components/ui/LoadingDots";

const machineStatusDots: Record<MachineStatus, string> = {
  running: "bg-success-700",
  idle: "bg-neutral-400",
  maintenance: "bg-warning-700",
};

export function MachineStatusLabel({
  status,
  label,
  badge = false,
}: {
  status: MachineStatus;
  label: string;
  badge?: boolean;
}) {
  return (
    <span
      className={cn(
        "text-ink-label inline-flex items-center gap-2 text-[14px] font-semibold",
        badge && "border-line bg-surface rounded-full border-[1.5px] px-3 py-1",
      )}
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", machineStatusDots[status])} />
      {label}
    </span>
  );
}

function FlowCards({ summary }: { summary: MillingSummary }) {
  const t = useTranslations("milling");
  const locale = useLocale();
  const count = (value: number) => formatCount(value, locale);

  return (
    <section aria-label={t("flow.title")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiTile
        icon="clock"
        tone="warning"
        label={t("flow.waiting")}
        value={count(summary.bagsWaiting)}
        detail={isBacklogged(summary.bagsWaiting) ? t("flow.backlog") : t("flow.bags")}
      />
      <KpiTile
        icon="mill"
        label={t("flow.milling")}
        value={count(summary.bagsMilling)}
        detail={t("flow.bags")}
      />
      <KpiTile
        icon="circle-check"
        tone="success"
        label={t("flow.milledToday")}
        value={count(summary.bagsMilledToday)}
        detail={t("flow.bags")}
      />
      <KpiTile
        icon="player-play"
        label={t("kpis.machinesRunning")}
        value={count(summary.machinesRunning)}
        detail={t("outOf", { total: count(summary.machinesInService) })}
      />
    </section>
  );
}

export async function millingLoader({ params }: LoaderFunctionArgs) {
  const projects = (await getProjects()).filter(isInService);
  const [onlyProject] = projects;

  if (projects.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, millingProjectHref(onlyProject.id)));
  }

  return { projects, milling: await getMillingSummary() };
}

export function MillingScreen() {
  const { projects: inService, milling } = useLoaderData<typeof millingLoader>();
  const t = useTranslations("milling");
  const common = useTranslations("common");
  const locale = useLocale();
  const summaries = inService.map((project) => ({
    project,
    summary: millingOf(milling, project.id),
  }));
  const total = combineSummaries(summaries.map((item) => item.summary));
  const count = (value: number) => formatCount(value, locale);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{t("title")}</PageTitle>

      <FlowCards summary={total} />

      <CardGrid>
        {summaries.map(({ project, summary }) => (
          <LinkCard
            key={project.id}
            title={common("projectTitle", { name: project.name })}
            href={millingProjectHref(project.id)}
            linkLabel={common("openProject")}
          >
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-brand-700 text-[28px] leading-tight font-bold">
                {count(summary.machinesRunning)}
              </span>
              <span className="text-ink-muted text-[15px] font-semibold">
                {t("outOf", { total: count(summary.machinesInService) })}
              </span>
              <span className="text-ink text-[15px] font-semibold">
                {t("project.machinesRunning")}
              </span>
            </p>

            <StatGrid
              divided
              stats={[
                { label: t("project.bagsMilling"), value: count(summary.bagsMilling) },
                { label: t("project.waitingShipments"), value: count(summary.waitingShipments) },
              ]}
            />
          </LinkCard>
        ))}
      </CardGrid>
    </div>
  );
}

export function MillingSkeleton() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonKpis count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
      <SkeletonCards>
        <SkeletonBar className="h-8 w-48" />
        <SkeletonStats count={2} />
      </SkeletonCards>
    </>
  );
}
