import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { TextArea } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import type { CashTransaction } from "@/lib/cashTransactions";
import { formatDateTime, formatMoney } from "@/lib/format";
import { createCancelSchema } from "./cash";
import type { CancelValues } from "./cash";
import { cancelTransaction } from "./cashApi";

type CancelTransactionFormProps = {
  transaction: CashTransaction;
  onCancelled: () => void;
  onClose: () => void;
};

export function CancelTransactionForm({
  transaction,
  onCancelled,
  onClose,
}: CancelTransactionFormProps) {
  const t = useTranslations("cash");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const schema = useMemo(() => createCancelSchema(), []);

  const { register, handleSubmit, formState, setError } = useForm<CancelValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  async function onSubmit(values: CancelValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await cancelTransaction(transaction.id, values);

    if (result.ok) {
      toast(toasts("cashCancelled"));
      onCancelled();
      return;
    }

    if (result.fieldErrors.reason !== undefined) {
      setError("reason", { message: result.fieldErrors.reason });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      <p className="text-ink text-[15px] font-semibold">
        {t("cancel.question", {
          description: transaction.description,
          amount: formatMoney(transaction.amount, locale),
          date: formatDateTime(transaction.at, locale),
        })}
      </p>

      <TextArea
        id="cash-cancel-reason"
        label={t("fields.cancelReason")}
        rows={2}
        error={formState.errors.reason?.message}
        {...register("reason")}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={formState.isDirty}
        locked={saveFailure.unknown}
        submitting={formState.isSubmitting}
        submitIcon="cancel"
        submitLabel={t("cancel.confirm")}
        savingLabel={t("cancel.cancelling")}
        cancelLabel={common("close")}
        onCancel={onClose}
      />
    </form>
  );
}
