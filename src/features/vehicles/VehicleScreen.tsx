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
import { VEHICLES_HREF, vehicleHref } from "@/lib/routes";
import { VehicleDrawers } from "./VehicleDrawers";
import {
  getVehicle,
  getVehicleCategories,
  getVehicleStatement,
  getVehicleStatementPdf,
} from "./vehiclesApi";

export async function vehicleLoader({ params, request }: LoaderFunctionArgs) {
  const id = params.vehicle ?? "";
  const search = new URL(request.url).searchParams;
  const range = statementRangeFromParams(search);
  const vehicle = await getVehicle(id);

  if (vehicle === undefined) {
    notFound();
  }

  const statement = await getVehicleStatement(vehicle.id, range);
  const drawer = accountDrawerFromParams(search, statement.lines);
  const choosing = drawer?.kind === "add" || drawer?.kind === "transaction";

  return {
    vehicle,
    range,
    statement,
    drawer,
    categories: choosing ? await getVehicleCategories() : [],
  };
}

export function VehicleScreen() {
  const { vehicle, range, statement, drawer, categories } = useLoaderData<typeof vehicleLoader>();
  const t = useTranslations("vehicles");
  const common = useTranslations("common");
  const hrefFor = (open: Record<string, string>) =>
    vehicleHref(vehicle.id, accountDrawerParams(range, open));

  return (
    <PageLayout
      backHref={VEHICLES_HREF}
      backLabel={common("back")}
      title={vehicle.name}
      description={<bdi dir="ltr">{vehicle.plate}</bdi>}
      action={
        <AccountActions
          module="vehicles"
          hrefFor={hrefFor}
          editLabel={t("edit")}
          deleteLabel={t("delete")}
        />
      }
    >
      <AccountTotals statement={statement} />

      <AccountStatementTable
        module="vehicles"
        range={range}
        hrefOf={(params) => vehicleHref(vehicle.id, params)}
        statement={statement}
        loadPdf={(language) =>
          getVehicleStatementPdf(
            vehicle.id,
            range,
            language,
            t("pdfFileName", { plate: vehicle.plate, language }),
          )
        }
      />

      <VehicleDrawers vehicle={vehicle} range={range} drawer={drawer} categories={categories} />
    </PageLayout>
  );
}

export function VehicleSkeleton() {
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
