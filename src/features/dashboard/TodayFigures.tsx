import type { ReactNode } from "react";
import { useLocale, useTranslations } from "use-intl";
import { cn } from "@/lib/cn";
import { formatCount, formatQuantity } from "@/lib/format";
import { inventoryProjectHref, refiningProjectHref } from "@/lib/routes";
import { CashCard } from "./CashCard";
import type { TodayFigures as Figures } from "./dashboard";
import { Figure, FigureCard, IconChip } from "./FigureCard";

type Refining = NonNullable<Figures["refining"]>;
type Mercury = NonNullable<Figures["mercury"]>;

function useFormats() {
  const t = useTranslations("dashboard.today");
  const locale = useLocale();

  return {
    count: (value: number) => formatCount(value, locale),
    grams: (value: number) => t("grams", { grams: formatQuantity(value, locale) }),
  };
}

function RefiningCard({
  project,
  refining,
  className,
}: {
  project: string;
  refining: Refining;
  className?: string;
}) {
  const t = useTranslations("dashboard.today.refining");
  const { count, grams } = useFormats();

  return (
    <FigureCard
      icon="flame"
      tone="gold"
      title={t("title")}
      link={{ href: refiningProjectHref(project), label: t("open") }}
      className={className}
    >
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-field bg-gold-50 border-gold-300 border p-4">
          <Figure
            label={t("gold")}
            value={grams(refining.goldGrams)}
            zero={refining.goldGrams === 0}
            large
            labelClassName="text-gold-700"
          />
        </div>
        <div className="rounded-field bg-surface-page border-line border p-4">
          <Figure
            label={t("goldWithMercury")}
            value={grams(refining.goldWithMercuryGrams)}
            zero={refining.goldWithMercuryGrams === 0}
            large
          />
        </div>
      </dl>

      <dl className="grid grid-cols-2 gap-4">
        <div className="flex items-center gap-3">
          <IconChip icon="flame" tone="gold" />
          <Figure
            label={t("refinings")}
            value={count(refining.refinings)}
            zero={refining.refinings === 0}
          />
        </div>
        <div className="flex items-center gap-3">
          <IconChip icon="scale" tone="warning" />
          <Figure
            label={t("notWeighed")}
            value={count(refining.notWeighed)}
            zero={refining.notWeighed === 0}
            valueClassName="text-warning-700"
          />
        </div>
      </dl>
    </FigureCard>
  );
}

function MercuryCard({
  project,
  mercury,
  className,
}: {
  project: string;
  mercury: Mercury;
  className?: string;
}) {
  const t = useTranslations("dashboard.today.mercury");
  const { grams } = useFormats();
  const { spentGrams, remainingGrams } = mercury;

  return (
    <FigureCard
      icon="flask"
      tone="brand"
      title={t("title")}
      link={{ href: inventoryProjectHref(project), label: t("open") }}
      className={className}
    >
      <div className="flex flex-col gap-1">
        <dl className="divide-line flex flex-col gap-4 divide-y">
          <div className="pb-4">
            <Figure label={t("spent")} value={grams(spentGrams)} zero={spentGrams === 0} large />
          </div>
          <Figure
            label={t("remaining")}
            value={remainingGrams === undefined ? "—" : grams(remainingGrams)}
            zero={remainingGrams === undefined || remainingGrams === 0}
            large
          />
        </dl>
        {remainingGrams === undefined ? (
          <p className="text-ink-faint text-xs font-semibold">{t("noStock")}</p>
        ) : null}
      </div>
    </FigureCard>
  );
}

function CountCard({
  icon,
  title,
  figures,
}: {
  icon: "shopping-bag" | "mill";
  title: string;
  figures: readonly { label: string; value: number }[];
}) {
  const { count } = useFormats();

  return (
    <FigureCard icon={icon} tone="brand" title={title}>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {figures.map((figure) => (
          <Figure
            key={figure.label}
            label={figure.label}
            value={count(figure.value)}
            zero={figure.value === 0}
          />
        ))}
      </dl>
    </FigureCard>
  );
}

type TodayFiguresProps = {
  project: string;
  figures: Figures;
  showParks?: boolean;
  attention: ReactNode;
};

export function TodayFigures({
  project,
  figures,
  showParks = false,
  attention,
}: TodayFiguresProps) {
  const t = useTranslations("dashboard.today");
  const { bags, grinders, refining, mercury, cash } = figures;
  const refiningAndMercury = refining !== undefined && mercury !== undefined;

  return (
    <div className="flex flex-col gap-5">
      {cash === undefined ? null : <CashCard project={project} cash={cash} showParks={showParks} />}

      {attention}

      {refining === undefined && mercury === undefined ? null : (
        <div className={cn("grid gap-5", refiningAndMercury && "xl:grid-cols-5")}>
          {refining === undefined ? null : (
            <RefiningCard project={project} refining={refining} className="xl:col-span-3" />
          )}
          {mercury === undefined ? null : (
            <MercuryCard project={project} mercury={mercury} className="xl:col-span-2" />
          )}
        </div>
      )}

      {bags === undefined && grinders === undefined ? null : (
        <div className="grid gap-5 lg:grid-cols-2">
          {bags === undefined ? null : (
            <CountCard
              icon="shopping-bag"
              title={t("bags.title")}
              figures={[
                { label: t("bags.arrived"), value: bags.arrived },
                { label: t("bags.ground"), value: bags.ground },
                { label: t("bags.grinding"), value: bags.grinding },
                { label: t("bags.notGround"), value: bags.notGround },
              ]}
            />
          )}
          {grinders === undefined ? null : (
            <CountCard
              icon="mill"
              title={t("grinders.title")}
              figures={[
                { label: t("grinders.total"), value: grinders.total },
                { label: t("grinders.maintenance"), value: grinders.maintenance },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}
