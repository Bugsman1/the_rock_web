import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, LinkCard, StatGrid } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { getCustomerPage } from "@/lib/customersApi";
import { formatCount } from "@/lib/format";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { customersProjectHref } from "@/lib/routes";
import { SkeletonCards, SkeletonHeader, SkeletonStats } from "@/components/ui/LoadingDots";

export async function customersLoader({ params }: LoaderFunctionArgs) {
  const inService = (await getProjects()).filter(isInService);
  const [onlyProject] = inService;

  if (inService.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, customersProjectHref(onlyProject.id)));
  }

  return {
    projects: await Promise.all(
      inService.map(async (project) => ({
        project,
        customers: (await getCustomerPage("", 1, 1, project.id)).total,
      })),
    ),
  };
}

export function CustomersScreen() {
  const { projects } = useLoaderData<typeof customersLoader>();
  const t = useTranslations("customers");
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
          {projects.map(({ project, customers }) => (
            <LinkCard
              key={project.id}
              title={common("projectTitle", { name: project.name })}
              href={customersProjectHref(project.id)}
              linkLabel={common("openProject")}
            >
              <StatGrid
                stats={[{ label: t("customerCount"), value: formatCount(customers, locale) }]}
              />
            </LinkCard>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

export function CustomersSkeleton() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards>
        <SkeletonStats count={1} />
      </SkeletonCards>
    </>
  );
}
