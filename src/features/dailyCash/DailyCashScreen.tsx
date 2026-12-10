import { redirect, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { CardGrid, LinkCard, StatGrid } from "@/components/ui/Cards";
import { PageTitle } from "@/components/ui/PageHeader";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedHref } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";
import { dailyCashProjectHref } from "@/lib/routes";
import type { DailyBalance } from "./dailyCash";
import { getDailyBalances } from "./dailyCashApi";
import { SkeletonCards, SkeletonHeader, SkeletonStats } from "@/components/ui/LoadingDots";

export async function dailyCashLoader({ params }: LoaderFunctionArgs) {
  const balances = await getDailyBalances();
  const [onlyProject] = balances;

  if (balances.length === 1 && onlyProject !== undefined) {
    const locale = isLocale(params.locale) ? params.locale : defaultLocale;
    throw redirect(localizedHref(locale, dailyCashProjectHref(onlyProject.project)));
  }

  return { balances };
}

export function useDailyBalanceStats() {
  const t = useTranslations("dailyCash.balances");
  const locale = useLocale();

  return (balance: DailyBalance | undefined) => [
    { label: t("available"), value: formatMoney(balance?.available ?? 0, locale) },
    { label: t("balance"), value: formatMoney(balance?.balance ?? 0, locale) },
    { label: t("pendingExpense"), value: formatMoney(balance?.pendingExpense ?? 0, locale) },
  ];
}

export function DailyCashScreen() {
  const { balances } = useLoaderData<typeof dailyCashLoader>();
  const t = useTranslations("dailyCash");
  const common = useTranslations("common");
  const balanceStats = useDailyBalanceStats();

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{t("title")}</PageTitle>

      {balances.length === 0 ? (
        <p className="rounded-card border-line bg-surface text-ink-muted border-[1.5px] p-6 text-[15px] font-semibold">
          {t("noProjects")}
        </p>
      ) : (
        <CardGrid>
          {balances.map((balance) => (
            <LinkCard
              key={balance.project}
              title={common("projectTitle", { name: balance.projectName })}
              href={dailyCashProjectHref(balance.project)}
              linkLabel={common("openProject")}
            >
              <StatGrid stats={balanceStats(balance)} />
            </LinkCard>
          ))}
        </CardGrid>
      )}
    </div>
  );
}

export function DailyCashSkeleton() {
  return (
    <>
      <SkeletonHeader />
      <SkeletonCards>
        <SkeletonStats count={2} />
      </SkeletonCards>
    </>
  );
}
