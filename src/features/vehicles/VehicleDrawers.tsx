import { useTranslations } from "use-intl";
import { AccountTransactionDrawers } from "@/components/account/AccountTransactionDrawers";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { statementRangeParams } from "@/lib/accountStatement";
import type { AccountCategory, AccountDrawer, StatementRange } from "@/lib/accountStatement";
import { VEHICLES_HREF, vehicleHref } from "@/lib/routes";
import { VehicleForm } from "./VehicleForm";
import type { Vehicle } from "./vehicles";
import {
  createVehicleCategory,
  createVehicleTransaction,
  deleteVehicle,
  deleteVehicleTransaction,
  updateVehicleTransaction,
} from "./vehiclesApi";

type VehicleDrawersProps = {
  vehicle: Vehicle;
  range: StatementRange;
  drawer: AccountDrawer | undefined;
  categories: readonly AccountCategory[];
};

export function VehicleDrawers({ vehicle, range, drawer, categories }: VehicleDrawersProps) {
  const t = useTranslations("vehicles");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const can = useCan();
  const replace = useReplace();
  const { close } = useRouteDrawer(vehicleHref(vehicle.id, statementRangeParams(range)));

  return (
    <>
      <Drawer
        open={drawer?.kind === "edit" && can("vehicles", "edit")}
        title={t("form.editTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <VehicleForm vehicle={vehicle} onSaved={close} onCancel={close} />
      </Drawer>

      <AccountTransactionDrawers
        module="vehicles"
        drawer={drawer}
        categories={categories}
        api={{
          create: (values, at, key) => createVehicleTransaction(vehicle.id, values, at, key),
          update: (id, values, at) => updateVehicleTransaction(vehicle.id, id, values, at),
          createCategory: createVehicleCategory,
          remove: deleteVehicleTransaction,
        }}
        onClose={close}
      />

      <DeleteDrawer
        open={drawer?.kind === "delete" && can("vehicles", "delete")}
        title={t("remove.title")}
        question={t("remove.question", { name: vehicle.name })}
        deletedMessage={toasts("vehicleDeleted")}
        onDelete={() => deleteVehicle(vehicle.id)}
        onDeleted={() => replace(VEHICLES_HREF)}
        onClose={close}
      />
    </>
  );
}
