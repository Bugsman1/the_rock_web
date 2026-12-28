import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useFieldArray, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { DrawerActions } from "@/components/ui/Drawer";
import { FormError } from "@/components/ui/FieldError";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime } from "@/lib/datetime";
import { useDateTimeMessages, WhenAndNoteFields, whenOf } from "./AccountFields";
import { DeliveriesInvoice } from "./DeliveriesInvoice";
import { createDeliveriesSchema, INVOICE_MAX_DELIVERIES, isDeliveryField } from "./supplierAccount";
import type { DeliveriesValues, DeliveryRow } from "./supplierAccount";
import { useResourceLabel } from "./SupplierParts";
import type { Supplier } from "./suppliers";
import { addDelivery } from "./suppliersApi";

/** A row's last refused or unanswered save. */
type Failure = { message: string | undefined; unknown: boolean };

function emptyRow(): DeliveryRow {
  return { key: crypto.randomUUID(), resource: "", quantity: Number.NaN, price: Number.NaN };
}

type NewDeliveriesFormProps = {
  supplier: Supplier;
  onClose: () => void;
};

/** Several resources received at once: the API takes one delivery per request, so each row is
 * sent on its own, with its own Idempotency-Key, and a saved row is never sent again. */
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
  const [saved, setSaved] = useState<Readonly<Record<string, string>>>({});
  const [failures, setFailures] = useState<Readonly<Record<string, Failure>>>({});
  const { errors, isSubmitting } = formState;

  const project = useWatch({ control, name: "project" });
  const resources = supplier.resources.filter((resource) => resource.projectId === project);
  const rows = useWatch({ control, name: "rows" });
  const chosen = new Set(rows.map((row) => row.resource));
  // Each resource goes in one row: no row is offered once every resource has one.
  const roomForRow =
    fields.length < INVOICE_MAX_DELIVERIES &&
    (resources.length === 0 || fields.length < resources.length);
  const savedIds = fields.flatMap((row) => saved[row.key] ?? []);
  const done = savedIds.length === fields.length;
  const unanswered = fields.some((row) => failures[row.key]?.unknown === true);
  // What every delivery shares stays as sent once one was, or may have been, saved.
  const sharedLocked = savedIds.length > 0 || unanswered || isSubmitting;

  async function onSubmit(values: DeliveriesValues) {
    const at = combineDateAndTime(values.date, values.time);

    if (at === undefined) return;

    const ids: Record<string, string> = { ...saved };
    const failed: Record<string, Failure> = {};

    for (const [index, row] of values.rows.entries()) {
      if (ids[row.key] !== undefined) continue;

      const result = await addDelivery(supplier.id, { ...values, ...row }, at, row.key);

      if (result.ok) {
        ids[row.key] = result.id;
        setSaved({ ...ids });
        continue;
      }

      for (const [field, message] of Object.entries(result.fieldErrors)) {
        if (!isDeliveryField(field)) continue;

        if (field === "date" || field === "time" || field === "note") {
          setError(field, { message });
        } else {
          setError(`rows.${index}.${field}`, { message });
        }
      }

      const unknown = result.unknown === true;
      failed[row.key] = { message: result.message, unknown };

      // The server does not answer: the next rows would not be saved either.
      if (unknown) break;
    }

    setFailures(failed);

    if (values.rows.every((row) => ids[row.key] !== undefined)) {
      toast(toasts("deliveriesAdded", { count: values.rows.length }));
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <fieldset disabled={sharedLocked} className="grid gap-4 sm:grid-cols-2">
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
        const isSaved = saved[field.key] !== undefined;
        const failure = failures[field.key];
        const rowErrors = errors.rows?.[index];
        const number = index + 1;

        return (
          <fieldset
            key={field.id}
            disabled={isSaved || failure?.unknown === true || isSubmitting}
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

            {isSaved ? (
              <p className="text-success-700 text-[14px] font-bold sm:col-span-2">
                {t("deliveries.rowSaved")}
              </p>
            ) : null}
            {!isSaved && failure !== undefined ? (
              <div className="sm:col-span-2">
                <FormError
                  message={
                    failure.unknown
                      ? t("deliveries.rowUnknown")
                      : (failure.message ?? common("saveFailed"))
                  }
                />
              </div>
            ) : null}
            {!isSaved && failure?.unknown !== true && fields.length > 1 ? (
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

      {roomForRow && !sharedLocked ? (
        <div>
          <Button variant="secondary" width="auto" onClick={() => append(emptyRow())}>
            <Icon name="plus" />
            {t("deliveries.addRow")}
          </Button>
        </div>
      ) : null}

      {!done && savedIds.length > 0 && !isSubmitting ? (
        <DeliveriesInvoice ids={savedIds} label={t("deliveries.downloadInvoice")} />
      ) : null}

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
          submitLabel={
            Object.keys(failures).length > 0 ? t("deliveries.retry") : t("deliveries.create")
          }
          savingLabel={t("form.saving")}
          cancelLabel={common("cancel")}
          onCancel={onClose}
        />
      )}
    </form>
  );
}
