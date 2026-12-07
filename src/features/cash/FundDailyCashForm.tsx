import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm } from "react-hook-form";
import { useTranslations } from "use-intl";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TextArea, TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime, nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import type { Project } from "@/lib/projects";
import { fundDailyCash } from "./cashApi";
import { createFundingSchema, isFundingField } from "./dailyFunding";
import type { FundingValues } from "./dailyFunding";

type FundDailyCashFormProps = {
  project: Project;
  onSaved: () => void;
  onCancel: () => void;
};

export function FundDailyCashForm({ project, onSaved, onCancel }: FundDailyCashFormProps) {
  const t = useTranslations("cash");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [now] = useState(() => new Date());
  const schema = useMemo(
    () =>
      createFundingSchema({
        required: common("validation.required"),
        dateInvalid: common("validation.dateInvalid"),
        timeInvalid: common("validation.timeInvalid"),
        amountInvalid: t("form.amountInvalid"),
      }),
    [common, t],
  );
  const { control, register, handleSubmit, formState, setError } = useForm<FundingValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      amount: Number.NaN,
      date: todayAsInputValue(now),
      time: nowAsTimeValue(now),
      notes: "",
    },
  });
  const { field: date } = useController({ control, name: "date" });
  const { field: time } = useController({ control, name: "time" });
  const { errors } = formState;

  async function onSubmit(values: FundingValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const at = combineDateAndTime(values.date, values.time);

    if (at === undefined) {
      saveFailure.fail();
      return;
    }

    const result = await fundDailyCash(project.id, values, at, idempotencyKey);

    if (result.ok) {
      toast(toasts("dailyCashFunded"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isFundingField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ReadOnlyField label={common("project")} value={project.name} />
        </div>

        <div className="sm:col-span-2">
          <TextField
            id="funding-amount"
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
          id="funding-date"
          label={t("fields.date")}
          required
          pickerLabel={common("openCalendar")}
          placeholder={common("datePlaceholder")}
          error={errors.date?.message}
          {...date}
        />

        <TimeField
          id="funding-time"
          label={t("form.time")}
          required
          placeholder={common("timePlaceholder")}
          error={errors.time?.message}
          {...time}
        />

        <div className="sm:col-span-2">
          <TextArea
            id="funding-notes"
            label={t("fund.notes")}
            rows={2}
            error={errors.notes?.message}
            {...register("notes")}
          />
        </div>
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="circle-check"
        submitLabel={t("fund.submit")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
