import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { useResourceName } from "@/components/resources/useResourceName";
import { Checkbox } from "@/components/ui/Checkbox";
import { useToast } from "@/components/ui/Toast";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextArea, TextField } from "@/components/ui/TextField";
import { formatQuantity } from "@/lib/format";
import { createResourceChangeSchema, quantityAfterChange } from "./resources";
import type { Resource, ResourceChangeType, ResourceChangeValues } from "./resources";
import { changeResourceQuantity } from "./resourcesApi";

const changeFields: readonly (keyof ResourceChangeValues)[] = [
  "quantity",
  "note",
  "supplier",
  "price",
];

function isChangeField(value: string): value is keyof ResourceChangeValues {
  return changeFields.some((field) => field === value);
}

type ResourceChangeFormProps = {
  resource: Resource;
  type: ResourceChangeType;
  onSaved: () => void;
  onCancel: () => void;
};

export function ResourceChangeForm({ resource, type, onSaved, onCancel }: ResourceChangeFormProps) {
  const t = useTranslations("inventory");
  const resourceName = useResourceName();
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const available = type === "decrease" ? resource.currentQuantity : undefined;
  const offersSupplier = type === "increase" && resource.suppliers.length > 0;
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const schema = useMemo(
    () =>
      createResourceChangeSchema(
        {
          required: common("validation.required"),
          quantityInvalid: t("errors.changeInvalid"),
          quantityTooMuch: t("errors.quantityTooMuch", {
            left: formatQuantity(resource.currentQuantity, locale),
          }),
          priceInvalid: t("errors.priceInvalid"),
          priceAboveZero: t("errors.priceAboveZero"),
        },
        type,
        available,
      ),
    [t, common, locale, resource.currentQuantity, type, available],
  );

  const { control, register, handleSubmit, formState, setError } = useForm<ResourceChangeValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      quantity: Number.NaN,
      note: "",
      fromSupplier: false,
      supplier: "",
      price: Number.NaN,
      paidFromCash: false,
    },
  });

  const { errors } = formState;
  const [quantity, fromSupplier] = useWatch({ control, name: ["quantity", "fromSupplier"] });
  const after = quantityAfterChange(resource.currentQuantity, type, quantity);

  async function onSubmit(values: ResourceChangeValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await changeResourceQuantity(resource.id, type, values, idempotencyKey);

    if (result.ok) {
      toast(type === "increase" ? toasts("stockIncreased") : toasts("stockDecreased"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isChangeField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <ReadOnlyField label={t("fields.name")} value={resourceName(resource)} />
        <ReadOnlyField label={t("fields.project")} value={resource.projectName} />
        <ReadOnlyField
          label={t("fields.currentQuantity")}
          value={formatQuantity(resource.currentQuantity, locale)}
        />
        <ReadOnlyField
          label={t("fields.quantityAfter")}
          value={after === undefined ? "—" : formatQuantity(after, locale)}
          emphasis={after !== undefined}
        />

        <div className="sm:col-span-2">
          <TextField
            id="resource-change-quantity"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("fields.quantity")}
            required
            error={errors.quantity?.message}
            {...register("quantity", { valueAsNumber: true })}
          />
        </div>

        {offersSupplier ? (
          <div className="sm:col-span-2">
            <Checkbox
              id="resource-change-from-supplier"
              label={t("form.fromSupplier")}
              {...register("fromSupplier")}
            />
          </div>
        ) : null}

        {offersSupplier && fromSupplier ? (
          <Select
            id="resource-change-supplier"
            label={t("fields.supplier")}
            required
            placeholder={t("form.supplierPlaceholder")}
            options={resource.suppliers.map((choice) => ({
              value: choice.id,
              label: choice.name,
            }))}
            error={errors.supplier?.message}
            {...register("supplier")}
          />
        ) : null}

        {type === "increase" ? (
          <TextField
            id="resource-change-price"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={fromSupplier ? t("fields.deliveryPrice") : t("fields.purchasePrice")}
            required
            error={errors.price?.message}
            {...register("price", { valueAsNumber: true })}
          />
        ) : null}

        {type === "increase" && !fromSupplier ? (
          <div className="self-end pb-2">
            <Checkbox
              id="resource-change-paid-from-cash"
              label={t("form.paidFromCash")}
              {...register("paidFromCash")}
            />
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <TextArea
            id="resource-change-note"
            label={t("fields.note")}
            rows={2}
            error={errors.note?.message}
            {...register("note")}
          />
        </div>
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={type === "increase" ? "plus" : "minus"}
        submitLabel={t(`form.${type}Submit`)}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
