import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useFieldArray, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { DrawerActions } from "@/components/ui/Drawer";
import { FormError, useSaveFailure } from "@/components/ui/FieldError";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime } from "@/lib/datetime";
import { useDateTimeMessages, WhenAndNoteFields, whenOf } from "./AccountFields";
import { DeliveriesInvoice } from "./DeliveriesInvoice";
import { createDeliveriesSchema, INVOICE_MAX_DELIVERIES } from "./supplierAccount";
import type { DeliveriesValues, DeliveryRow } from "./supplierAccount";
import { useResourceLabel } from "./SupplierParts";
import type { Supplier } from "./suppliers";
import { addDeliveries } from "./suppliersApi";

function emptyRow(): DeliveryRow {
  return { resource: "", quantity: Number.NaN, price: Number.NaN };
}

type NewDeliveriesFormProps = {
  supplier: Supplier;
  onClose: () => void;
};

/** Several resources received at once, saved together or not at all. One Idempotency-Key for
 * the form: a retry after no answer sends the same request again and creates nothing twice. */
export function NewDeliveriesForm({ supplier, onClose }: NewDeliveriesFormProps) {
  const t = useTranslations("suppliers");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const resourceLabel = useResourceLabel();
  const messages = useDateTimeMessages();
  const schema = useMemo(
    () =>
      createDeliveriesSchema({
        ...messages,
        quantityInvalid: t("errors.quantityInvalid"),
        priceInvalid: t("errors.priceInvalid"),
      }),
    [messages, t],
  );
  const projects = [
    ...new Map(
      supplier.resources.map((resource) => [resource.projectId, resource.projectName]),
    ).entries(),
  ];

  const { control, register, handleSubmit, formState, setError, setValue } =
    useForm<DeliveriesValues>({
      mode: "onTouched",
      resolver: zodResolver(schema),
      defaultValues: {
        project: projects.length === 1 ? (projects[0]?.[0] ?? "") : "",
        ...whenOf(undefined),
        note: "",
        rows: [emptyRow()],
      },
    });
  const { fields, append, remove } = useFieldArray({ control, name: "rows" });
  const { field: date } = useController({ control, name: "date" });
  const { field: time } = useController({ control, name: "time" });
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [savedIds, setSavedIds] = useState<readonly string[]>();
  const saveFailure = useSaveFailure();
  const { errors, isSubmitting } = formState;

  const project = useWatch({ control, name: "project" });
  const resources = supplier.resources.filter((resource) => resource.projectId === project);
  const rows = useWatch({ control, name: "rows" });
  const chosen = new Set(rows.map((row) => row.resource));
  // Each resource goes in one row: no row is offered once every resource has one.
  const roomForRow =
    fields.length < INVOICE_MAX_DELIVERIES &&
    (resources.length === 0 || fields.length < resources.length);
  const done = savedIds !== undefined;
  // What may have been saved is sent again as it was.
  const locked = done || saveFailure.unknown || isSubmitting;

  async function onSubmit(values: DeliveriesValues) {
    saveFailure.clear();

    const at = combineDateAndTime(values.date, values.time);

    if (at === undefined) {
      saveFailure.fail();
      return;
    }

    const result = await addDeliveries(supplier.id, values, at, idempotencyKey);

    if (result.ok) {
      setSavedIds(result.ids);
      toast(toasts("deliveriesAdded", { count: result.ids.length }));
      return;
    }

    // The date and the note are every row's: a refusal of either is shown on the shared field.
    for (const errorsOfRow of [result.fieldErrors, ...result.rowErrors]) {
      if (errorsOfRow.date !== undefined) setError("date", { message: errorsOfRow.date });
      if (errorsOfRow.note !== undefined) setError("note", { message: errorsOfRow.note });
    }

    result.rowErrors.forEach((errorsOfRow, index) => {
      for (const field of ["resource", "quantity", "price"] as const) {
        const message = errorsOfRow[field];

        if (message !== undefined) setError(`rows.${index}.${field}`, { message });
      }
    });

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
        {projects.length > 1 ? (
          <div className="sm:col-span-2">
            <Select
              id="delivery-project"
              label={t("formFields.project")}
              required
              placeholder={t("formFields.projectPlaceholder")}
              options={projects.map(([value, label]) => ({ value, label }))}
              {...register("project", {
                onChange: () => {
                  fields.forEach((_, index) => setValue(`rows.${index}.resource`, ""));
                },
              })}
            />
          </div>
        ) : null}

        <WhenAndNoteFields
          idPrefix="delivery"
          date={date}
          time={time}
          note={register("note")}
          errors={{
            date: errors.date?.message,
            time: errors.time?.message,
            note: errors.note?.message,
          }}
        />
      </fieldset>

      {fields.map((field, index) => {
        const rowErrors = errors.rows?.[index];
        const number = index + 1;

        return (
          <fieldset
            key={field.id}
            disabled={locked}
            className="border-line rounded-card grid gap-4 border-[1.5px] p-4 sm:grid-cols-2"
          >
            <legend className="text-ink px-1 text-[14px] font-bold">
              {t("deliveries.row", { number })}
            </legend>

            <div className="sm:col-span-2">
              <Select
                id={`delivery-resource-${index}`}
                label={t("formFields.resource")}
                required
                placeholder={t("formFields.resourcePlaceholder")}
                options={resources
                  .filter(
                    (resource) => resource.id === rows[index]?.resource || !chosen.has(resource.id),
                  )
                  .map((resource) => ({ value: resource.id, label: resourceLabel(resource) }))}
                error={rowErrors?.resource?.message}
                {...register(`rows.${index}.resource`)}
              />
            </div>

            <TextField
              id={`delivery-quantity-${index}`}
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("formFields.quantity")}
              required
              error={rowErrors?.quantity?.message}
              {...register(`rows.${index}.quantity`, { valueAsNumber: true })}
            />

            <TextField
              id={`delivery-price-${index}`}
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("formFields.price")}
              error={rowErrors?.price?.message}
              {...register(`rows.${index}.price`, { valueAsNumber: true })}
            />

            {done ? (
              <p className="text-success-700 text-[14px] font-bold sm:col-span-2">
                {t("deliveries.rowSaved")}
              </p>
            ) : null}
            {!done && !saveFailure.unknown && fields.length > 1 ? (
              <div className="sm:col-span-2">
                <Button
                  variant="secondary"
                  width="auto"
                  onClick={() => remove(index)}
                  aria-label={t("deliveries.removeRow", { number })}
                >
                  <Icon name="trash" />
                  {t("delete")}
                </Button>
              </div>
            ) : null}
          </fieldset>
        );
      })}

      {roomForRow && !locked ? (
        <div>
          <Button variant="secondary" width="auto" onClick={() => append(emptyRow())}>
            <Icon name="plus" />
            {t("deliveries.addRow")}
          </Button>
        </div>
      ) : null}

      {saveFailure.failure === undefined ? null : (
        <FormError
          message={
            saveFailure.unknown
              ? t("deliveries.unknown")
              : (saveFailure.failure.message ?? common("saveFailed"))
          }
        />
      )}

      {done ? (
        <div className="border-line bg-surface -mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t-[1.5px] px-6 py-4">
          <Button variant="primary" width="auto" onClick={onClose}>
            <Icon name="circle-check" />
            {common("close")}
          </Button>
          <DeliveriesInvoice ids={savedIds} label={t("deliveries.downloadInvoice")} />
        </div>
      ) : (
        <DrawerActions
          dirty={formState.isDirty}
          submitting={isSubmitting}
          submitIcon="plus"
          submitLabel={saveFailure.unknown ? t("deliveries.retry") : t("deliveries.create")}
          savingLabel={t("form.saving")}
          cancelLabel={common("cancel")}
          onCancel={onClose}
        />
      )}
    </form>
  );
}
