import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, LinkCard, StatGrid } from "@/components/ui/Cards";
import {
  SkeletonBar,
  SkeletonCards,
  SkeletonHeader,
  SkeletonStats,
} from "@/components/ui/LoadingDots";
import { AmountsEye, HIDDEN_AMOUNT, PageTitle, useAmountsShown } from "@/components/ui/PageHeader";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";
import { isInService, rowOfProject } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { parkStatementHref } from "@/lib/routes";
import { getBalances } from "./cashApi";

export async function parkCashLoader({ params }: LoaderFunctionArgs) {
  const parkProjects = (await getProjects()).filter(
    (project) => isInService(project) && project.hasUnloadingParks === true,
  );
  const [onlyProject] = parkProjects;

  if (parkProjects.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, parkStatementHref(onlyProject.id)));
  }

  const balances = await getBalances();

  return {
    projects: parkProjects.map((project) => ({
      project,
      balance: rowOfProject(balances, project.id),
    })),
  };
}

export function ParkCashScreen() {
  const { projects } = useLoaderData<typeof parkCashLoader>();
  const t = useTranslations("cash");
  const common = useTranslations("common");
  const locale = useLocale();
  const shown = useAmountsShown();
  const money = (amount: number | undefined) =>
    shown ? formatMoney(amount ?? 0, locale) : HIDDEN_AMOUNT;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>{t("parkCash.title")}</PageTitle>
        {projects.length === 0 ? null : <AmountsEye />}
      </div>

      {projects.length === 0 ? (
        <p className="rounded-card border-line bg-surface text-ink-muted border-[1.5px] p-6 text-[15px] font-semibold">
          {t("parkCash.noProjects")}
        </p>
      ) : (
        <CardGrid>
          {projects.map(({ project, balance }) => (
            <LinkCard
              key={project.id}
              title={common("projectTitle", { name: project.name })}
              href={parkStatementHref(project.id)}
              linkLabel={common("openProject")}
            >
              <StatGrid
                stats={[
                  { label: t("balances.eastParkBalance"), value: money(balance?.eastParkBalance) },
                  { label: t("balances.westParkBalance"), value: money(balance?.westParkBalance) },
                ]}
              />
            </LinkCard>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

export function ParkCashSkeleton() {
  return (
    <>
      <SkeletonHeader>
        <SkeletonBar className="size-11 rounded-full" />
      </SkeletonHeader>
      <SkeletonCards>
        <SkeletonStats count={2} />
      </SkeletonCards>
    </>
  );
}
