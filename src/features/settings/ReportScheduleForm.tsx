import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useController, useForm } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { Checkbox } from "@/components/ui/Checkbox";
import { DrawerActions } from "@/components/ui/Drawer";
import { FieldError, SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Select } from "@/components/ui/Select";
import { TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { languageName } from "@/i18n/languageName";
import { locales } from "@/i18n/locales";
import { PHONE_PLACEHOLDER, sanitizePhone } from "@/lib/phone";
import type { Project } from "@/lib/projects";
import {
  createReportScheduleSchema,
  isReportScheduleField,
  reportScheduleValues,
  weekdays,
} from "./reportSchedules";
import type { ReportSchedule, ReportScheduleValues } from "./reportSchedules";
import { createReportSchedule, updateReportSchedule } from "./reportSchedulesApi";

type ReportScheduleFormProps = {
  schedule: ReportSchedule | undefined;
  projects: readonly Project[];
  onSaved: () => void;
  onCancel: () => void;
};

type ChoiceField = "weekdays" | "projects";

function toggled(chosen: readonly string[], value: string): string[] {
  return chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value];
}

export function ReportScheduleForm({
  schedule,
  projects,
  onSaved,
  onCancel,
}: ReportScheduleFormProps) {
  const t = useTranslations("settings.reports");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const toast = useToast();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const schema = useMemo(
    () =>
      createReportScheduleSchema({
        required: common("validation.required"),
        phoneInvalid: common("validation.phoneInvalid"),
        timeInvalid: common("validation.timeInvalid"),
      }),
    [common],
  );

  const { control, register, handleSubmit, formState, setError } = useForm<ReportScheduleValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: reportScheduleValues(schedule, locale),
  });
  const { field: time } = useController({ control, name: "time" });
  const { errors } = formState;

  const choices: Record<
    ChoiceField,
    { allLabel: string; options: { value: string; label: string }[] }
  > = {
    weekdays: {
      allLabel: t("everyDay"),
      options: weekdays.map((day) => ({ value: String(day), label: t(`weekdays.${day}`) })),
    },
    projects: {
      allLabel: t("allProjects"),
      options: projects.map((project) => ({ value: project.id, label: project.name })),
    },
  };

  async function onSubmit(values: ReportScheduleValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result =
      schedule === undefined
        ? await createReportSchedule(values, idempotencyKey)
        : await updateReportSchedule(schedule.id, values);

    if (result.ok) {
      toast(toasts(schedule === undefined ? "reportScheduleAdded" : "reportScheduleUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isReportScheduleField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <TextField
        id="report-name"
        label={t("fields.name")}
        autoComplete="off"
        error={errors.name?.message}
        {...register("name")}
      />

      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <TextField
            id="report-phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            label={t("fields.phone")}
            required
            placeholder={PHONE_PLACEHOLDER}
            autoComplete="off"
            error={errors.phone?.message}
            {...field}
            onChange={(event) => field.onChange(sanitizePhone(event.target.value))}
          />
        )}
      />

      <TimeField
        id="report-time"
        label={t("fields.time")}
        required
        placeholder={common("timePlaceholder")}
        error={errors.time?.message}
        {...time}
      />

      {(["weekdays", "projects"] satisfies ChoiceField[]).map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <div className="flex flex-col gap-1.5">
              <MultiSelect
                id={`report-${name}`}
                label={t(`fields.${name}`)}
                allLabel={choices[name].allLabel}
                options={choices[name].options}
                chosen={field.value}
                onToggle={(value) => field.onChange(toggled(field.value, value))}
              />
              <FieldError id={`report-${name}-error`} message={errors[name]?.message} />
            </div>
          )}
        />
      ))}

      <Select
        id="report-language"
        label={t("fields.language")}
        required
        options={locales.map((language) => ({ value: language, label: languageName(language) }))}
        error={errors.language?.message}
        {...register("language")}
      />

      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <Checkbox
            id="report-enabled"
            label={t("fields.enabled")}
            checked={field.value}
            onChange={(event) => field.onChange(event.target.checked)}
            onBlur={field.onBlur}
          />
        )}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={schedule === undefined ? "plus" : "circle-check"}
        submitLabel={schedule === undefined ? t("form.create") : t("form.save")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
