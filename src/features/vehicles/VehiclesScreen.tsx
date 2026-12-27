import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { BalanceAmount } from "@/components/account/AccountStatement";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { TablePanel } from "@/components/ui/TablePanel";
import { SkeletonActions, SkeletonHeader, SkeletonTable } from "@/components/ui/LoadingDots";
import { useCan } from "@/lib/accessContext";
import { formatMoney } from "@/lib/format";
import { NEW_VEHICLE_HREF, VEHICLES_HREF, vehicleHref } from "@/lib/routes";
import { VehicleForm } from "./VehicleForm";
import type { Vehicle } from "./vehicles";
import { getVehicles } from "./vehiclesApi";

export async function vehiclesLoader({ request }: LoaderFunctionArgs) {
  return {
    vehicles: await getVehicles(),
    creating: new URL(request.url).searchParams.get("add") === "1",
  };
}

function VehiclesTable({ vehicles }: { vehicles: readonly Vehicle[] }) {
  const t = useTranslations("vehicles");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, locale);
  const columns: DataColumn<Vehicle>[] = [
    {
      key: "name",
      header: t("fields.name"),
      rowLink: true,
      className: "text-ink font-bold",
      cell: (vehicle) => <span dir="auto">{vehicle.name}</span>,
    },
    {
      key: "type",
      header: t("fields.type"),
      className: "text-ink font-semibold",
      cell: (vehicle) => (vehicle.type === undefined ? "—" : t(`types.${vehicle.type}`)),
    },
    {
      key: "plate",
      header: t("fields.plate"),
      className: "text-ink font-semibold",
      cell: (vehicle) => <bdi dir="ltr">{vehicle.plate}</bdi>,
    },
    {
      key: "income",
      header: t("fields.income"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (vehicle) => money(vehicle.income),
    },
    {
      key: "expense",
      header: t("fields.expense"),
      align: "end",
      className: "text-ink font-semibold",
      cell: (vehicle) => money(vehicle.expense),
    },
    {
      key: "balance",
      header: t("fields.balance"),
      align: "end",
      className: "text-ink font-bold",
      cell: (vehicle) => <BalanceAmount amount={vehicle.balance} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={vehicles}
      rowKey={(vehicle) => vehicle.id}
      empty={t("empty")}
      rowLink={(vehicle) => ({
        href: vehicleHref(vehicle.id),
        label: t("open", { name: vehicle.name }),
      })}
    />
  );
}

export function VehiclesScreen() {
  const { vehicles, creating } = useLoaderData<typeof vehiclesLoader>();
  const t = useTranslations("vehicles");
  const common = useTranslations("common");
  const can = useCan();
  const { close } = useRouteDrawer(VEHICLES_HREF);

  return (
    <PageLayout
      backLabel={common("back")}
      title={t("title")}
      action={
        can("vehicles", "add") ? (
          <ButtonLink href={NEW_VEHICLE_HREF} variant="primary">
            <Icon name="plus" />
            {t("new")}
          </ButtonLink>
        ) : null
      }
    >
      <TablePanel title={t("listTitle")}>
        <VehiclesTable vehicles={vehicles} />
      </TablePanel>

      <Drawer
        open={creating && can("vehicles", "add")}
        title={t("form.newTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <VehicleForm vehicle={undefined} onSaved={close} onCancel={close} />
      </Drawer>
    </PageLayout>
  );
}

export function VehiclesSkeleton() {
  return (
    <>
      <SkeletonHeader>
        <SkeletonActions count={1} />
      </SkeletonHeader>
      <SkeletonTable columns={6} />
    </>
  );
}
