import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, LinkCard, StatGrid } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { formatCount, formatMoney } from "@/lib/format";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { suppliersProjectHref } from "@/lib/routes";
import { suppliersOf } from "./suppliers";
import { getSupplierSummary } from "./suppliersApi";
import { SkeletonCards, SkeletonHeader, SkeletonStats } from "@/components/ui/LoadingDots";

export async function suppliersLoader({ params }: LoaderFunctionArgs) {
  const inService = (await getProjects()).filter(isInService);
  const [onlyProject] = inService;

  if (inService.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, suppliersProjectHref(onlyProject.id)));
  }

  const summary = await getSupplierSummary();

  return {
    projects: inService.map((project) => ({ project, summary: suppliersOf(summary, project.id) })),
  };
}

export function SuppliersScreen() {
  const { projects } = useLoaderData<typeof suppliersLoader>();
  const t = useTranslations("suppliers");
  const common = useTranslations("common");
  const locale = useLocale();

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{t("title")}</PageTitle>

      {projects.length === 0 ? (
        <p className="rounded-card border-line bg-surface text-ink-muted border-[1.5px] p-6 text-[15px] font-semibold">
          {t("noProjects")}
        </p>
      ) : (
        <CardGrid>
          {projects.map(({ project, summary }) => (
            <LinkCard
              key={project.id}
              title={common("projectTitle", { name: project.name })}
              href={suppliersProjectHref(project.id)}
              linkLabel={common("openProject")}
            >
              <StatGrid
                stats={[
                  { label: t("supplierCount"), value: formatCount(summary.suppliers, locale) },
                  { label: t("fields.paid"), value: formatMoney(summary.paid, locale) },
                  { label: t("fields.delivered"), value: formatMoney(summary.delivered, locale) },
                  { label: t("status.owed"), value: formatMoney(summary.owed, locale) },
                  { label: t("status.advance"), value: formatMoney(summary.advance, locale) },
                ]}
              />
            </LinkCard>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

export function SuppliersSkeleton() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards>
        <SkeletonStats count={5} />
      </SkeletonCards>
    </>
  );
}
