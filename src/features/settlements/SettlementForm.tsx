import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "use-intl";
import { FormSection } from "@/components/ui/Cards";
import { Checkbox } from "@/components/ui/Checkbox";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import type { SaveResult } from "@/lib/api/client";
import type { ShipmentRecord } from "@/lib/shipments";
import { SettlementRefinings, useRefiningsToSettle } from "./SettlementRefinings";
import { createNewSettlementSchema, savedSettlementKind } from "./settlements";
import type { NewSettlementValues, SettlementKind } from "./settlements";

const settlementFields: readonly (keyof NewSettlementValues)[] = [
  "shipmentId",
  "grindingCostPerBag",
  "refiningCostPerGram",
  "debt",
  "debtDescription",
  "testGoldWeight",
  "includesPassengers",
  "includesDebts",
  "costsNotReturned",
  "refiningIds",
];

const partialChoices = ["includesPassengers", "includesDebts"] as const;
const finalChoices = ["costsNotReturned"] as const;

function isSettlementField(value: string): value is keyof NewSettlementValues {
  return settlementFields.some((field) => field === value);
}

type SettlementFormProps = {
  kind: SettlementKind;
  defaultValues: NewSettlementValues;
  shipments?: readonly ShipmentRecord[];
  testBags?: number;
  submitLabel: string;
  savedMessage: string;
  sticky?: boolean;
  onSave: (
    values: NewSettlementValues,
    savedKind: SettlementKind,
  ) => Promise<SaveResult<keyof NewSettlementValues>>;
  onCancel: () => void;
};

export function SettlementForm({
  kind,
  defaultValues,
  shipments,
  testBags = 0,
  submitLabel,
  savedMessage,
  sticky,
  onSave,
  onCancel,
}: SettlementFormProps) {
  const t = useTranslations("settlements");
  const common = useTranslations("common");
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const [saved, setSaved] = useState(false);
  const choosingRefinings = shipments !== undefined;

  const schema = useMemo(
    () =>
      createNewSettlementSchema(
        {
          amountInvalid: t("errors.amountInvalid"),
          descriptionTooLong: t("errors.descriptionTooLong"),
          shipmentRequired: t("errors.shipmentRequired"),
          refiningsRequired: t("errors.refiningsRequired"),
        },
        kind === "partial" && choosingRefinings,
      ),
    [t, kind, choosingRefinings],
  );

  const { control, register, handleSubmit, formState, setError, setValue } =
    useForm<NewSettlementValues>({
      mode: "onTouched",
      resolver: zodResolver(schema),
      defaultValues,
    });

  const { errors } = formState;
  const shipmentId = useWatch({ control, name: "shipmentId" });
  const refinings = useRefiningsToSettle(choosingRefinings ? shipmentId : "");
  const refiningCount = refinings.status === "ready" ? refinings.refinings.length : 0;
  const shipmentTestBags =
    shipments === undefined
      ? testBags
      : (shipments.find((shipment) => shipment.id === shipmentId)?.testBags ?? 0);

  async function onSubmit(values: NewSettlementValues) {
    if (saveFailure.unknown || (choosingRefinings && refinings.status !== "ready")) {
      return;
    }

    if (choosingRefinings && refiningCount > 0 && values.refiningIds.length === 0) {
      setError("refiningIds", { message: t("errors.refiningsRequired") });
      return;
    }

    saveFailure.clear();

    const result = await onSave(
      values,
      choosingRefinings ? savedSettlementKind(kind, refiningCount, values.refiningIds) : kind,
    );

    if (result.ok) {
      toast(savedMessage);
      setSaved(true);
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isSettlementField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  function amountField(
    name: "grindingCostPerBag" | "refiningCostPerGram" | "testGoldWeight" | "debt",
  ) {
    return (
      <TextField
        id={`settlement-${name}`}
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        label={t(`fields.${name}`)}
        error={errors[name]?.message}
        {...register(name, { valueAsNumber: true })}
      />
    );
  }

  function choiceField(name: (typeof partialChoices)[number] | (typeof finalChoices)[number]) {
    return (
      <Controller
        key={name}
        control={control}
        name={name}
        render={({ field }) => (
          <Checkbox
            id={`settlement-${name}`}
            label={t(`fields.${name}`)}
            checked={field.value}
            onChange={(event) => field.onChange(event.target.checked)}
            onBlur={field.onBlur}
          />
        )}
      />
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {shipments === undefined ? null : (
        <FormSection title={t("form.shipmentTitle")}>
          <Select
            id="settlement-shipment"
            label={t("fields.shipment")}
            required
            placeholder={t("form.shipmentPlaceholder")}
            options={shipments.map((shipment) => ({
              value: shipment.id,
              label: shipment.shipmentNumber,
            }))}
            error={errors.shipmentId?.message}
            {...register("shipmentId", {
              onChange: () => {
                setValue("refiningIds", []);
                setValue("testGoldWeight", Number.NaN);
              },
            })}
          />
        </FormSection>
      )}

      {choosingRefinings && shipmentId !== "" ? (
        <FormSection title={t("refinings.title")}>
          <Controller
            control={control}
            name="refiningIds"
            render={({ field }) => (
              <SettlementRefinings
                state={refinings}
                final={kind === "final"}
                chosenIds={field.value}
                error={errors.refiningIds?.message}
                onChange={(ids) => field.onChange(ids)}
              />
            )}
          />
        </FormSection>
      ) : null}

      <FormSection title={t("form.amountsTitle")}>
        {amountField("grindingCostPerBag")}
        {amountField("refiningCostPerGram")}
        {kind === "final" && shipmentTestBags > 0 ? amountField("testGoldWeight") : null}
        {amountField("debt")}
        <TextField
          id="settlement-debtDescription"
          label={t("fields.debtDescription")}
          maxLength={200}
          dir="auto"
          error={errors.debtDescription?.message}
          {...register("debtDescription")}
        />
      </FormSection>

      {kind === "partial" ? (
        <FormSection title={t("form.partialTitle")}>{partialChoices.map(choiceField)}</FormSection>
      ) : (
        finalChoices.map(choiceField)
      )}

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting || saved}
        submitIcon="receipt"
        submitLabel={submitLabel}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
        {...(sticky === undefined ? {} : { sticky })}
      />
    </form>
  );
}
