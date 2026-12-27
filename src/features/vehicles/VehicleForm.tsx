import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { createVehicleSchema, isVehicleField, vehicleTypes } from "./vehicles";
import type { Vehicle, VehicleValues } from "./vehicles";
import { createVehicle, updateVehicle } from "./vehiclesApi";

type VehicleFormProps = {
  vehicle: Vehicle | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

export function VehicleForm({ vehicle, onSaved, onCancel }: VehicleFormProps) {
  const t = useTranslations("vehicles");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const schema = useMemo(
    () =>
      createVehicleSchema({
        required: common("validation.required"),
        amountInvalid: t("errors.balanceInvalid"),
      }),
    [common, t],
  );

  const { register, handleSubmit, formState, setError } = useForm<VehicleValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      name: vehicle?.name ?? "",
      plate: vehicle?.plate ?? "",
      type: vehicle?.type ?? "",
      openingBalance: vehicle?.openingBalance ?? 0,
    },
  });
  const { errors } = formState;

  async function onSubmit(values: VehicleValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result =
      vehicle === undefined
        ? await createVehicle(values, idempotencyKey)
        : await updateVehicle(vehicle.id, values);

    if (result.ok) {
      toast(toasts(vehicle === undefined ? "vehicleAdded" : "vehicleUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isVehicleField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <TextField
        id="vehicle-name"
        label={t("fields.name")}
        required
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />

      <TextField
        id="vehicle-plate"
        label={t("fields.plate")}
        required
        autoComplete="off"
        dir="ltr"
        error={errors.plate?.message}
        {...register("plate")}
      />

      <Select
        id="vehicle-type"
        label={t("fields.type")}
        required
        placeholder={t("form.typePlaceholder")}
        options={vehicleTypes.map((type) => ({ value: type, label: t(`types.${type}`) }))}
        error={errors.type?.message}
        {...register("type")}
      />

      <TextField
        id="vehicle-opening-balance"
        type="number"
        step="any"
        label={t("fields.openingBalance")}
        error={errors.openingBalance?.message}
        {...register("openingBalance", { valueAsNumber: true })}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={vehicle === undefined ? "plus" : "circle-check"}
        submitLabel={vehicle === undefined ? t("form.create") : t("form.save")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
