import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { createMineSchema, isMineField } from "./mines";
import type { Mine, MineValues } from "./mines";
import { createMine, updateMine } from "./minesApi";

type MineFormProps = {
  mine: Mine | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

export function MineForm({ mine, onSaved, onCancel }: MineFormProps) {
  const t = useTranslations("mines");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const schema = useMemo(
    () =>
      createMineSchema({
        required: common("validation.required"),
        latitudeInvalid: t("errors.latitudeInvalid"),
        longitudeInvalid: t("errors.longitudeInvalid"),
        amountInvalid: t("errors.balanceInvalid"),
      }),
    [common, t],
  );

  const { register, handleSubmit, formState, setError } = useForm<MineValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      name: mine?.name ?? "",
      latitude: mine?.latitude ?? Number.NaN,
      longitude: mine?.longitude ?? Number.NaN,
      openingBalance: mine?.openingBalance ?? 0,
    },
  });
  const { errors } = formState;

  async function onSubmit(values: MineValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result =
      mine === undefined
        ? await createMine(values, idempotencyKey)
        : await updateMine(mine.id, values);

    if (result.ok) {
      toast(toasts(mine === undefined ? "mineAdded" : "mineUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isMineField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <TextField
        id="mine-name"
        label={t("fields.name")}
        required
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="mine-latitude"
          type="number"
          step="any"
          inputMode="decimal"
          dir="ltr"
          label={t("fields.latitude")}
          required
          error={errors.latitude?.message}
          {...register("latitude", { valueAsNumber: true })}
        />

        <TextField
          id="mine-longitude"
          type="number"
          step="any"
          inputMode="decimal"
          dir="ltr"
          label={t("fields.longitude")}
          required
          error={errors.longitude?.message}
          {...register("longitude", { valueAsNumber: true })}
        />
      </div>

      <TextField
        id="mine-opening-balance"
        type="number"
        step="any"
        inputMode="decimal"
        label={t("fields.openingBalance")}
        required
        error={errors.openingBalance?.message}
        {...register("openingBalance", { valueAsNumber: true })}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={mine === undefined ? "plus" : "circle-check"}
        submitLabel={mine === undefined ? t("form.create") : t("form.save")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
