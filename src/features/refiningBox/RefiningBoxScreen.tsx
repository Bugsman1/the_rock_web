import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, LinkCard, StatGrid } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { SkeletonCards, SkeletonHeader, SkeletonStats } from "@/components/ui/LoadingDots";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { formatQuantity } from "@/lib/format";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { refiningBoxProjectHref } from "@/lib/routes";
import { projectBoxesOf } from "./refiningBox";
import { getRefiningBoxes } from "./refiningBoxApi";

export async function refiningBoxLoader({ params }: LoaderFunctionArgs) {
  const [projects, boxes] = await Promise.all([getProjects(), getRefiningBoxes()]);
  const projectBoxes = projectBoxesOf(projects.filter(isInService), boxes);
  const [onlyProject] = projectBoxes;

  if (projectBoxes.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, refiningBoxProjectHref(onlyProject.project)));
  }

  return { projectBoxes };
}

export function RefiningBoxScreen() {
  const { projectBoxes } = useLoaderData<typeof refiningBoxLoader>();
  const t = useTranslations("refiningBox");
  const common = useTranslations("common");
  const locale = useLocale();

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{t("title")}</PageTitle>

      {projectBoxes.length === 0 ? (
        <p className="rounded-card border-line bg-surface text-ink-muted border-[1.5px] p-6 text-[15px] font-semibold">
          {t("noProjects")}
        </p>
      ) : (
        <CardGrid>
          {projectBoxes.map((box) => (
            <LinkCard
              key={box.project}
              title={common("projectTitle", { name: box.projectName })}
              href={refiningBoxProjectHref(box.project)}
              linkLabel={common("openProject")}
            >
              <StatGrid
                stats={[
                  {
                    label: t("inBox"),
                    value: t("grams", { grams: formatQuantity(box.quantity, locale) }),
                  },
                ]}
              />
            </LinkCard>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

export function RefiningBoxSkeleton() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards>
        <SkeletonStats count={1} />
      </SkeletonCards>
    </>
  );
}
