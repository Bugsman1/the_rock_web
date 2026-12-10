import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { combineDateAndTime, nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { formatMoney } from "@/lib/format";
import { PHONE_PLACEHOLDER, sanitizePhone } from "@/lib/phone";
import type { ProjectId } from "@/lib/projects";
import { isPaidPerGram, jobChoices } from "./employeeJobs";
import { createEmployeeSchema, currentPay, isEmployeeField } from "./employees";
import type { Employee, EmployeeInput, EmployeeValues } from "./employees";
import { createEmployee, updateEmployee } from "./employeesApi";
import { useNextMatricule } from "./useNextMatricule";

type EmployeeFormProps = {
  project: ProjectId;
  employee: Employee | undefined;
  onSaved: () => void;
  onCancel: () => void;
};

function defaultValues(employee: Employee | undefined): EmployeeInput {
  return employee === undefined
    ? {
        name: "",
        job: "",
        phone: "",
        monthlySalary: Number.NaN,
        costPerGram: Number.NaN,
        openingBalance: Number.NaN,
        startedOn: "",
        startTime: "",
        endedOn: "",
      }
    : {
        name: employee.name,
        job: employee.job,
        phone: employee.phone,
        monthlySalary: employee.monthlySalary ?? Number.NaN,
        costPerGram: employee.costPerGram ?? Number.NaN,
        openingBalance: employee.openingBalance?.amount ?? Number.NaN,
        startedOn: todayAsInputValue(new Date(employee.startedAt)),
        startTime: nowAsTimeValue(new Date(employee.startedAt)),
        endedOn: employee.endedOn ?? "",
      };
}

export function EmployeeForm({ project, employee, onSaved, onCancel }: EmployeeFormProps) {
  const t = useTranslations("employees");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const resolvers = useMemo(() => {
    const messages = {
      required: common("validation.required"),
      phoneInvalid: common("validation.phoneInvalid"),
      dateInvalid: common("validation.dateInvalid"),
      timeInvalid: common("validation.timeInvalid"),
      salaryInvalid: t("errors.salaryInvalid"),
      costInvalid: t("errors.costInvalid"),
      endBeforeStart: t("errors.endBeforeStart"),
      openingBalanceInvalid: t("errors.openingBalanceInvalid"),
    };

    return {
      monthly: zodResolver(createEmployeeSchema(messages, false)),
      perGram: zodResolver(createEmployeeSchema(messages, true)),
    };
  }, [t, common]);

  const { control, register, handleSubmit, formState, setError } = useForm<
    EmployeeInput,
    unknown,
    EmployeeValues
  >({
    mode: "onTouched",
    resolver: (values, context, options) =>
      (isPaidPerGram(values.job) ? resolvers.perGram : resolvers.monthly)(values, context, options),
    defaultValues: defaultValues(employee),
  });

  const { errors } = formState;
  const job = useWatch({ control, name: "job" });
  const paidPerGram = isPaidPerGram(job);
  const nextMatricule = useNextMatricule(project, job, employee === undefined);

  async function onSubmit(values: EmployeeValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const startedAt = combineDateAndTime(values.startedOn, values.startTime);

    if (startedAt === undefined) {
      saveFailure.fail();
      return;
    }

    const result =
      employee === undefined
        ? await createEmployee(project, values, startedAt, idempotencyKey)
        : await updateEmployee(employee.id, values, startedAt);

    if (result.ok) {
      toast(toasts(employee === undefined ? "employeeAdded" : "employeeUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isEmployeeField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ReadOnlyField
            label={t("fields.matricule")}
            value={employee?.matricule ?? nextMatricule ?? "—"}
          />
        </div>

        <TextField
          id="employee-name"
          label={t("fields.name")}
          required
          autoComplete="off"
          error={errors.name?.message}
          {...register("name")}
        />

        <Select
          id="employee-job"
          label={t("fields.job")}
          required
          placeholder={t("form.jobPlaceholder")}
          options={jobChoices(employee?.paidPerGram).map((title) => ({
            value: title,
            label: t(`jobTitles.${title}`),
          }))}
          error={errors.job?.message}
          {...register("job")}
        />

        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <TextField
              id="employee-phone"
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

        {employee === undefined ? (
          paidPerGram ? (
            <TextField
              key="cost"
              id="employee-cost"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("fields.costPerGram")}
              required
              error={errors.costPerGram?.message}
              {...register("costPerGram", { valueAsNumber: true })}
            />
          ) : (
            <TextField
              key="salary"
              id="employee-salary"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              label={t("fields.monthlySalary")}
              required
              error={errors.monthlySalary?.message}
              {...register("monthlySalary", { valueAsNumber: true })}
            />
          )
        ) : (
          <ReadOnlyField
            label={employee.paidPerGram ? t("fields.costPerGram") : t("fields.monthlySalary")}
            value={formatMoney(currentPay(employee), locale)}
          />
        )}

        <TextField
          id="employee-opening-balance"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          label={t("fields.openingBalance")}
          error={errors.openingBalance?.message}
          {...register("openingBalance", { valueAsNumber: true })}
        />

        <Controller
          control={control}
          name="startedOn"
          render={({ field }) => (
            <DateField
              id="employee-started-on"
              label={t("fields.startedOn")}
              required
              pickerLabel={common("openCalendar")}
              placeholder={common("datePlaceholder")}
              error={errors.startedOn?.message}
              {...field}
            />
          )}
        />

        <Controller
          control={control}
          name="startTime"
          render={({ field }) => (
            <TimeField
              id="employee-start-time"
              label={t("fields.startTime")}
              required
              placeholder={common("timePlaceholder")}
              error={errors.startTime?.message}
              {...field}
            />
          )}
        />

        <Controller
          control={control}
          name="endedOn"
          render={({ field }) => (
            <DateField
              id="employee-ended-on"
              label={t("fields.endedOn")}
              pickerLabel={common("openCalendar")}
              placeholder={common("datePlaceholder")}
              error={errors.endedOn?.message}
              {...field}
            />
          )}
        />
      </div>

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon={employee === undefined ? "plus" : "circle-check"}
        submitLabel={employee === undefined ? t("form.create") : t("form.save")}
        savingLabel={t("form.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
