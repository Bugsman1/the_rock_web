import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm } from "react-hook-form";
import { useTranslations } from "use-intl";
import { NewCategoryField } from "@/components/cash/NewCategoryField";
import { DateField } from "@/components/ui/DateField";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { Select } from "@/components/ui/Select";
import { TextArea, TextField, TimeField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import type { Module } from "@/lib/access";
import { useCan } from "@/lib/accessContext";
import {
  createAccountTransactionSchema,
  expenseProject,
  isAccountTransactionField,
} from "@/lib/accountStatement";
import type {
  AccountCategory,
  AccountLine,
  AccountTransactionValues,
} from "@/lib/accountStatement";
import type { SaveResult } from "@/lib/api/client";
import type { CustomCategoryValues, SavedCategory, TransactionType } from "@/lib/cashTransactions";
import { combineDateAndTime, nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import type { IsoTimestamp } from "@/lib/format";
import { getProjectName } from "@/lib/projectsApi";

type TransactionSave = Promise<SaveResult<keyof AccountTransactionValues>>;

export type AccountTransactionApi = {
  create: (values: AccountTransactionValues, at: IsoTimestamp, key: string) => TransactionSave;
  update: (id: string, values: AccountTransactionValues, at: IsoTimestamp) => TransactionSave;
  createCategory: (
    values: CustomCategoryValues,
    key: string,
  ) => Promise<SavedCategory<AccountCategory>>;
};

type AccountTransactionFormProps = {
  module: Module;
  type: TransactionType;
  line: AccountLine | undefined;
  categories: readonly AccountCategory[];
  api: AccountTransactionApi;
  onSaved: () => void;
  onCancel: () => void;
};

function initialValues(
  type: TransactionType,
  line: AccountLine | undefined,
): AccountTransactionValues {
  const moment = line === undefined ? new Date() : new Date(line.at);

  return {
    category: line?.category ?? "",
    amount: line?.amount ?? Number.NaN,
    date: todayAsInputValue(moment),
    time: nowAsTimeValue(moment),
    description: line?.description ?? "",
    project: expenseProject(type, line),
  };
}

export function AccountTransactionForm({
  module,
  type,
  line,
  categories,
  api,
  onSaved,
  onCancel,
}: AccountTransactionFormProps) {
  const t = useTranslations("account");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const can = useCan();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [added, setAdded] = useState<readonly AccountCategory[]>([]);
  const schema = useMemo(
    () =>
      createAccountTransactionSchema({
        required: common("validation.required"),
        amountInvalid: t("amountInvalid"),
        dateInvalid: common("validation.dateInvalid"),
        timeInvalid: common("validation.timeInvalid"),
      }),
    [common, t],
  );

  const { control, register, handleSubmit, formState, setError, setValue } =
    useForm<AccountTransactionValues>({
      mode: "onTouched",
      resolver: zodResolver(schema),
      defaultValues: initialValues(type, line),
    });
  const { field: date } = useController({ control, name: "date" });
  const { field: time } = useController({ control, name: "time" });
  const { errors } = formState;
  const project = expenseProject(type, line);
  const knownName = line?.project?.name;
  const [fetchedName, setFetchedName] = useState<string>();
  const projectName = knownName ?? fetchedName;
  const choices = [...categories, ...added].filter((category) => category.type === type);

  useEffect(() => {
    if (project !== undefined && knownName === undefined) {
      void getProjectName(project).then(setFetchedName);
    }
  }, [project, knownName]);

  useEffect(() => {
    const latest = added.at(-1);

    if (latest !== undefined) {
      setValue("category", latest.id, { shouldDirty: true, shouldValidate: true });
    }
  }, [added, setValue]);

  async function onSubmit(values: AccountTransactionValues) {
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
      line === undefined
        ? await api.create(values, at, idempotencyKey)
        : await api.update(line.id, values, at);

    if (result.ok) {
      toast(toasts(line === undefined ? "accountTransactionAdded" : "accountTransactionUpdated"));
      onSaved();
      return;
    }

    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isAccountTransactionField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Select
            id="account-transaction-category"
            label={t("transactions.fields.category")}
            required
            placeholder={t("transactions.categoryPlaceholder")}
            options={choices.map((category) => ({ value: category.id, label: category.name }))}
            error={errors.category?.message}
            {...register("category")}
          />
        </div>

        {can(module, "add") ? (
          <div className="sm:col-span-2">
            <NewCategoryField
              id="account-new-category-name"
              type={type}
              create={api.createCategory}
              onAdded={(category) => setAdded((current) => [...current, category])}
            />
          </div>
        ) : null}

        {project === undefined ? null : (
          <div className="sm:col-span-2">
            <TextField
              id="account-transaction-project"
              label={t("transactions.fields.project")}
              readOnly
              value={projectName ?? ""}
            />
          </div>
        )}

        <div className="sm:col-span-2">
          <TextField
            id="account-transaction-amount"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("transactions.fields.amount")}
            required
            error={errors.amount?.message}
            {...register("amount", { valueAsNumber: true })}
          />
        </div>

        <DateField
          id="account-transaction-date"
          label={t("transactions.fields.date")}
          required
          pickerLabel={common("openCalendar")}
          placeholder={common("datePlaceholder")}
          error={errors.date?.message}
          {...date}
        />

        <TimeField
          id="account-transaction-time"
          label={t("transactions.fields.time")}
          required
          placeholder={common("timePlaceholder")}
          error={errors.time?.message}
          {...time}
        />

        <div className="sm:col-span-2">
          <TextArea
            id="account-transaction-description"
            label={t("transactions.fields.description")}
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
        submitIcon={line === undefined ? "plus" : "circle-check"}
        submitLabel={line === undefined ? t("transactions.create") : t("save")}
        savingLabel={t("saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
