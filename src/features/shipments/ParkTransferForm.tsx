import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { TextArea } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { formatCount, formatMoney } from "@/lib/format";
import { PARK_TRANSFER_COST_PER_BAG } from "@/lib/parks";
import type { Park } from "@/lib/parks";
import { NOTES_MAX_LENGTH } from "./shipments";
import { createParkTransfer } from "./shipmentsApi";

type ParkTransferFormProps = {
  shipmentId: string;
  toPark: Park;
  bagCount: number;
  onSaved: () => void;
  onCancel: () => void;
};

/** The confirmation of a transfer: what moves and what it costs, before it is recorded. */
export function ParkTransferForm({
  shipmentId,
  toPark,
  bagCount,
  onSaved,
  onCancel,
}: ParkTransferFormProps) {
  const t = useTranslations("shipments.parkTransfers");
  const parkNames = useTranslations("parks");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const cost = formatMoney(bagCount * PARK_TRANSFER_COST_PER_BAG, locale);

  async function submit() {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();
    setSaving(true);

    const result = await createParkTransfer(shipmentId, toPark, notes, idempotencyKey);

    setSaving(false);

    if (result.ok) {
      toast(toasts("parkTransferred"));
      onSaved();
      return;
    }

    setIdempotencyKey(crypto.randomUUID());
    saveFailure.report(result);
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-5"
    >
      <p className="text-ink text-[15px] font-semibold">
        {t("question", { park: parkNames(toPark), cost })}
      </p>

      <ReadOnlyField label={t("bags")} value={formatCount(bagCount, locale)} />
      <ReadOnlyField label={t("cost")} value={cost} emphasis />

      <TextArea
        id="park-transfer-notes"
        label={t("notes")}
        rows={2}
        maxLength={NOTES_MAX_LENGTH}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
      />

      <SaveFailureMessage failure={saveFailure.failure} />

      <DrawerActions
        dirty={notes !== ""}
        locked={saveFailure.unknown}
        submitting={saving}
        submitIcon="arrow-right"
        submitLabel={t("confirm")}
        savingLabel={t("saving")}
        cancelLabel={common("cancel")}
        onCancel={onCancel}
      />
    </form>
  );
}
