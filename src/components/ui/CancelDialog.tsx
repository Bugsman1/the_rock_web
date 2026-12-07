import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { Icon } from "@/components/ui/Icon";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { TextArea } from "@/components/ui/TextField";
import type { SaveResult } from "@/lib/api/client";
import { createCancelReasonSchema } from "@/lib/cancelReason";
import type { CancelReasonValues } from "@/lib/cancelReason";

type CancelDialogLabels = {
  title: string;
  question: string;
  reason: string;
  confirm: string;
  cancelling: string;
  keep: string;
};

type CancelFormProps = {
  labels: CancelDialogLabels;
  onClose: () => void;
  onConfirm: (values: CancelReasonValues) => Promise<SaveResult<keyof CancelReasonValues>>;
  onCancelled: () => void;
};

function CancelForm({ labels, onClose, onConfirm, onCancelled }: CancelFormProps) {
  const saveFailure = useSaveFailure();
  const schema = useMemo(() => createCancelReasonSchema(), []);

  const { register, handleSubmit, formState, setError } = useForm<CancelReasonValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  async function onSubmit(values: CancelReasonValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const result = await onConfirm(values);

    if (result.ok) {
      onCancelled();
      return;
    }

    if (result.fieldErrors.reason !== undefined) {
      setError("reason", { message: result.fieldErrors.reason });
    }

    saveFailure.report(result);
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <p className="text-ink text-[15px] font-semibold">{labels.question}</p>

      <TextArea
        id="cancel-reason"
        label={labels.reason}
        rows={3}
        error={formState.errors.reason?.message}
        {...register("reason")}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <div className="flex flex-wrap items-center gap-3">
        {saveFailure.unknown ? null : formState.isSubmitting ? (
          <div className="w-50">
            <LoadingDots label={labels.cancelling} />
          </div>
        ) : (
          <Button variant="danger" type="submit" width="auto">
            <Icon name="x" />
            {labels.confirm}
          </Button>
        )}
        <Button
          variant="secondary"
          width="auto"
          onClick={onClose}
          disabled={formState.isSubmitting}
        >
          {labels.keep}
        </Button>
      </div>
    </form>
  );
}

export function CancelDialog({ open, ...formProps }: CancelFormProps & { open: boolean }) {
  return (
    <Dialog open={open} title={formProps.labels.title} onClose={formProps.onClose}>
      <CancelForm {...formProps} />
    </Dialog>
  );
}
