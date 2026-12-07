import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslations } from "use-intl";
import { ActionButton } from "@/components/ui/ActionLink";
import { FormError } from "@/components/ui/FieldError";
import { TextField } from "@/components/ui/TextField";
import type { TransactionType } from "@/lib/cashTransactions";
import type { CashCategory } from "./cash";
import { asCashCategory, createCustomCategorySchema } from "./cashCategories";
import type { CustomCategoryValues } from "./cashCategories";
import { createCustomCategory } from "./cashApi";

type NewCategoryFieldProps = {
  type: TransactionType;
  onAdded: (category: CashCategory) => void;
};

export function NewCategoryField({ type, onAdded }: NewCategoryFieldProps) {
  const t = useTranslations("cash");
  const common = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const schema = useMemo(
    () => createCustomCategorySchema({ required: common("validation.required") }),
    [common],
  );
  const { register, handleSubmit, formState, setError, reset } = useForm<CustomCategoryValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { name: "", type },
  });

  const add = handleSubmit(async (values) => {
    setFailed(false);

    const result = await createCustomCategory(values, idempotencyKey);

    if (result.ok) {
      onAdded(asCashCategory(result.category));
      reset({ name: "", type });
      setIdempotencyKey(crypto.randomUUID());
      setOpen(false);
      return;
    }

    if (result.fieldErrors.name === undefined) {
      setFailed(true);
    } else {
      setError("name", { message: result.fieldErrors.name });
    }
  });

  if (!open) {
    return (
      <ActionButton icon="plus" variant="ghost" busy={false} onClick={() => setOpen(true)}>
        {t("categories.addCategory")}
      </ActionButton>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="cash-new-category-name"
            label={t("categories.fields.name")}
            required
            autoComplete="off"
            error={formState.errors.name?.message}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void add();
              }
            }}
            {...register("name")}
          />
        </div>
        <div className={formState.errors.name === undefined ? "" : "mb-6"}>
          <ActionButton icon="plus" busy={formState.isSubmitting} onClick={() => void add()}>
            {t("categories.add")}
          </ActionButton>
        </div>
      </div>
      {failed ? <FormError message={common("saveFailed")} /> : null}
    </div>
  );
}
