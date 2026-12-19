import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { Dialog, DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { formatCount } from "@/lib/format";
import { BAG_STEP } from "@/lib/grinding";
import type { ShipmentRecord } from "@/lib/shipments";
import { setBagCount } from "./shipmentsApi";
import {
  bagsLeftAfter,
  createBagCountSchema,
  mostBagsOf,
  tooManyCountOf,
} from "./shipmentBagCounts";
import type { BagCountKind, BagCountValues } from "./shipmentBagCounts";

type BagCountDialogProps = {
  shipment: ShipmentRecord;
  kind: BagCountKind;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
};

function BagCountForm({ shipment, kind, onClose, onSaved }: Omit<BagCountDialogProps, "open">) {
  const t = useTranslations(`shipments.${kind}`);
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();

  const schema = useMemo(
    () =>
      createBagCountSchema(
        {
          invalid: t("invalid"),
          tooMany: t("tooMany", { total: formatCount(tooManyCountOf(shipment, kind), locale) }),
        },
        mostBagsOf(shipment, kind),
      ),
    [t, shipment, kind, locale],
  );

  const { control, register, handleSubmit, formState, setError } = useForm<BagCountValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { bags: shipment[kind] > 0 ? shipment[kind] : Number.NaN },
  });
  const bags = useWatch({ control, name: "bags" });
  const leftAfter = bagsLeftAfter(shipment, kind, bags);

  async function onSubmit(values: BagCountValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await setBagCount(shipment.id, kind, values);

    if (result.ok) {
      toast(toasts(`${kind}Saved`));
      onSaved();
      return;
    }

    if (result.fieldErrors.bags !== undefined) {
      setError("bags", { message: result.fieldErrors.bags });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <TextField
        id={`bag-count-${kind}`}
        type="number"
        min={0}
        step={BAG_STEP}
        inputMode="decimal"
        label={t("field")}
        required
        error={formState.errors.bags?.message}
        {...register("bags", { valueAsNumber: true })}
      />

      <ReadOnlyField
        label={t("leftAfter")}
        value={leftAfter === undefined ? "—" : formatCount(leftAfter, locale)}
        emphasis={leftAfter !== undefined}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="circle-check"
        submitLabel={t("submit")}
        savingLabel={t("saving")}
        cancelLabel={common("cancel")}
        sticky={false}
        onCancel={onClose}
      />
    </form>
  );
}

export function BagCountDialog({ open, ...formProps }: BagCountDialogProps) {
  const t = useTranslations(`shipments.${formProps.kind}`);

  return (
    <Dialog
      open={open}
      title={t("title", { number: formProps.shipment.shipmentNumber })}
      onClose={formProps.onClose}
    >
      <BagCountForm {...formProps} />
    </Dialog>
  );
}
