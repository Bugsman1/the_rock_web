import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { useToast } from "@/components/ui/Toast";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { formatCount } from "@/lib/format";
import {
  activityStatuses,
  createNewGrindersSchema,
  GRINDER_NUMBER_MAX,
  isNewGrindersField,
  NEW_GRINDERS_MAX,
} from "@/lib/projects";
import type { NewGrindersValues, ProjectId } from "@/lib/projects";
import { createGrinders } from "@/lib/projectsApi";

type NewGrindersFormProps = {
  project: ProjectId;
  nextNumber: number;
  onSaved: () => void;
  onCancel: () => void;
};

export function NewGrindersForm({ project, nextNumber, onSaved, onCancel }: NewGrindersFormProps) {
  const t = useTranslations("settings.grinders");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const statuses = useTranslations("activityStatuses");
  const locale = useLocale();
  const saveFailure = useSaveFailure();

  const schema = useMemo(
    () =>
      createNewGrindersSchema({
        numberInvalid: t("form.errors.numberInvalid"),
        countInvalid: t("form.errors.countInvalid"),
        beyondMax: t("form.errors.beyondMax"),
      }),
    [t],
  );

  const { control, register, handleSubmit, formState, setError } = useForm<NewGrindersValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { from: Number.NaN, count: 1, status: "active" },
  });
  const [from, count] = useWatch({ control, name: ["from", "count"] });
  const range = schema.safeParse({ from, count, status: "active" }).success
    ? { from, to: from + count - 1 }
    : undefined;
  const { errors } = formState;

  async function onSubmit(values: NewGrindersValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await createGrinders(project, values, (numbers) =>
      t("form.errors.numbersTaken", {
        numbers: numbers.map((number) => formatCount(number, locale)).join(", "),
      }),
    );

    if (result.ok) {
      toast(toasts("machinesAdded", { count: values.count }));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isNewGrindersField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <TextField
        id="grinders-from"
        type="number"
        min={1}
        max={GRINDER_NUMBER_MAX}
        step={1}
        inputMode="numeric"
        dir="ltr"
        label={t("fields.from")}
        required
        error={errors.from?.message}
        {...register("from", { valueAsNumber: true })}
      />

      <p className="text-ink-muted -mt-3 text-[13px] font-semibold">
        {t("form.nextFree", { number: formatCount(nextNumber, locale) })}
      </p>

      <TextField
        id="grinders-count"
        type="number"
        min={1}
        max={NEW_GRINDERS_MAX}
        step={1}
        inputMode="numeric"
        dir="ltr"
        label={t("fields.count")}
        required
        error={errors.count?.message}
        {...register("count", { valueAsNumber: true })}
      />

      <ReadOnlyField
        label={t("form.added")}
        value={
          range === undefined
            ? "—"
            : t("form.range", {
                from: formatCount(range.from, locale),
                to: formatCount(range.to, locale),
                count: range.to - range.from + 1,
              })
        }
        emphasis={range !== undefined}
      />

      <Select
        id="grinders-status"
        label={t("fields.status")}
        required
        options={activityStatuses.map((status) => ({ value: status, label: statuses(status) }))}
        error={errors.status?.message}
        {...register("status")}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="plus"
        submitLabel={t("form.create", { count: range === undefined ? 1 : count })}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
