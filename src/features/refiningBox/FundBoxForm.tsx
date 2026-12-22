import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TextArea, TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { formatQuantity } from "@/lib/format";
import type { ProjectBox } from "./refiningBox";
import { createFundSchema } from "./refiningBox";
import type { FundValues } from "./refiningBox";
import { fundBox } from "./refiningBoxApi";

type FundBoxFormProps = {
  box: ProjectBox;
  onSaved: () => void;
  onCancel: () => void;
};

export function FundBoxForm({ box, onSaved, onCancel }: FundBoxFormProps) {
  const t = useTranslations("refiningBox");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const schema = useMemo(
    () => createFundSchema({ quantityInvalid: t("fund.quantityInvalid") }),
    [t],
  );
  const { control, register, handleSubmit, formState, setError } = useForm<FundValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { quantity: Number.NaN, note: "" },
  });
  const { errors } = formState;
  const quantity = useWatch({ control, name: "quantity" });
  const after = Number.isFinite(quantity) && quantity > 0 ? box.quantity + quantity : undefined;

  async function onSubmit(values: FundValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await fundBox(box.project, values, idempotencyKey);

    if (result.ok) {
      toast(toasts("refiningBoxFunded"));
      onSaved();
      return;
    }

    if (result.fieldErrors.quantity !== undefined) {
      setError("quantity", { message: result.fieldErrors.quantity });
    }
    if (result.fieldErrors.note !== undefined) {
      setError("note", { message: result.fieldErrors.note });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            id="box-fund-quantity"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            label={t("fund.quantity")}
            required
            error={errors.quantity?.message}
            {...register("quantity", { valueAsNumber: true })}
          />
        </div>

        <ReadOnlyField
          label={t("fund.now")}
          value={t("grams", { grams: formatQuantity(box.quantity, locale) })}
        />
        <ReadOnlyField
          label={t("fund.after")}
          value={after === undefined ? "—" : t("grams", { grams: formatQuantity(after, locale) })}
          emphasis={after !== undefined}
        />

        <div className="sm:col-span-2">
          <TextArea
            id="box-fund-note"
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
        submitIcon="plus"
        submitLabel={t("fund.submit")}
        savingLabel={t("fund.saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
