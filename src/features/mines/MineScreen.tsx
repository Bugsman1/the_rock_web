import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useTranslations } from "use-intl";
import {
  AccountActions,
  AccountStatementTable,
  AccountTotals,
} from "@/components/account/AccountStatement";
import { PageLayout } from "@/components/ui/PageHeader";
import {
  SkeletonActions,
  SkeletonDetails,
  SkeletonHeader,
  SkeletonTable,
} from "@/components/ui/LoadingDots";
import {
  accountDrawerFromParams,
  accountDrawerParams,
  statementRangeFromParams,
} from "@/lib/accountStatement";
import { notFound } from "@/lib/api/client";
import { MINES_HREF, mineHref } from "@/lib/routes";
import { MineDrawers } from "./MineDrawers";
import { coordinatesOf } from "./mines";
import { getMine, getMineCategories, getMineStatement, getMineStatementPdf } from "./minesApi";

export async function mineLoader({ params, request }: LoaderFunctionArgs) {
  const id = params.mine ?? "";
  const search = new URL(request.url).searchParams;
  const range = statementRangeFromParams(search);
  const mine = await getMine(id);

  if (mine === undefined) {
    notFound();
  }

  const statement = await getMineStatement(mine.id, range);
  const drawer = accountDrawerFromParams(search, statement.lines);
  const choosing = drawer?.kind === "add" || drawer?.kind === "transaction";

  return {
    mine,
    range,
    statement,
    drawer,
    categories: choosing ? await getMineCategories() : [],
  };
}

export function MineScreen() {
  const { mine, range, statement, drawer, categories } = useLoaderData<typeof mineLoader>();
  const t = useTranslations("mines");
  const common = useTranslations("common");
  const hrefFor = (open: Record<string, string>) =>
    mineHref(mine.id, accountDrawerParams(range, open));

  return (
    <PageLayout
      backHref={MINES_HREF}
      backLabel={common("back")}
      title={mine.name}
      description={<bdi dir="ltr">{coordinatesOf(mine)}</bdi>}
      action={
        <AccountActions
          module="mines"
          hrefFor={hrefFor}
          editLabel={t("edit")}
          deleteLabel={t("delete")}
        />
      }
    >
      <AccountTotals statement={statement} />

      <AccountStatementTable
        module="mines"
        range={range}
        hrefOf={(params) => mineHref(mine.id, params)}
        statement={statement}
        loadPdf={(language) =>
          getMineStatementPdf(
            mine.id,
            range,
            language,
            t("pdfFileName", { name: mine.name, language }),
          )
        }
      />

      <MineDrawers mine={mine} range={range} drawer={drawer} categories={categories} />
    </PageLayout>
  );
}

export function MineSkeleton() {
  return (
    <>
      <SkeletonHeader back description>
        <SkeletonActions count={4} />
      </SkeletonHeader>
      <SkeletonDetails count={4} />
      <SkeletonTable columns={6} />
    </>
  );
}
