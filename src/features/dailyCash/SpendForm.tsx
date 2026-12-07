import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TextArea, TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime } from "@/lib/datetime";
import { formatMoney } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";
import { createSpendSchema, isSpendField, spendFormValues } from "./dailyCash";
import type { DailyMovement, SpendValues } from "./dailyCash";
import { createSpend, updateSpend } from "./dailyCashApi";

type SpendFormProps = {
  project: ProjectId;
  available: number;
  spend: DailyMovement | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

export function SpendForm({ project, available, spend, onSaved, onCancel }: SpendFormProps) {
  const t = useTranslations("dailyCash");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const schema = useMemo(
    () =>
      createSpendSchema({
        required: common("validation.required"),
        dateInvalid: common("validation.dateInvalid"),
        timeInvalid: common("validation.timeInvalid"),
        amountInvalid: t("form.amountInvalid"),
      }),
    [common, t],
  );
  const { control, register, handleSubmit, formState, setError } = useForm<SpendValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: spendFormValues(spend, new Date()),
  });
  const { field: date } = useController({ control, name: "date" });
  const { field: time } = useController({ control, name: "time" });
  const { errors } = formState;

  async function onSubmit(values: SpendValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const at = combineDateAndTime(values.date, values.time);

    if (at === undefined) {
      saveFailure.fail();
      return;
    }

    const result =
      spend === undefined
        ? await createSpend(project, values, at, idempotencyKey)
        : await updateSpend(spend, values, at);

    if (result.ok) {
      toast(toasts(spend === undefined ? "dailySpendRecorded" : "dailySpendUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isSpendField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ReadOnlyField label={t("balances.available")} value={formatMoney(available, locale)} />
        </div>

        <div className="sm:col-span-2">
          <TextField
            id="daily-amount"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("fields.amount")}
            required
            error={errors.amount?.message}
            {...register("amount", { valueAsNumber: true })}
          />
        </div>

        <DateField
          id="daily-date"
          label={t("fields.date")}
          required
          pickerLabel={common("openCalendar")}
          placeholder={common("datePlaceholder")}
          error={errors.date?.message}
          {...date}
        />

        <TimeField
          id="daily-time"
          label={t("form.time")}
          required
          placeholder={common("timePlaceholder")}
          error={errors.time?.message}
          {...time}
        />

        <div className="sm:col-span-2">
          <TextArea
            id="daily-description"
            label={t("fields.description")}
            required
            rows={2}
            error={errors.description?.message}
            {...register("description")}
          />
        </div>
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={spend === undefined ? "minus" : "circle-check"}
        submitLabel={spend === undefined ? t("form.create") : t("form.save")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
