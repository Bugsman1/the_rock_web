import { z } from "zod";
import type { BackendFieldErrors, FieldErrors } from "./api/client";

const CANCEL_REASON_MAX_LENGTH = 1000;

export function createCancelReasonSchema() {
  return z.object({
    reason: z.string().max(CANCEL_REASON_MAX_LENGTH),
  });
}

export type CancelReasonValues = z.infer<ReturnType<typeof createCancelReasonSchema>>;

export function cancelReasonToApi(values: CancelReasonValues) {
  return { reason: values.reason.trim() };
}

export function cancelReasonErrorsFromApi(
  errors: BackendFieldErrors,
): FieldErrors<keyof CancelReasonValues> {
  return errors.reason === undefined ? {} : { reason: errors.reason };
}
