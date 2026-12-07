import { useState } from "react";
import { useRevalidator } from "react-router";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { CancelDialog } from "@/components/ui/CancelDialog";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import type { MillingOperation } from "@/lib/grinding";
import { cancelGrinding } from "./millingApi";

export function CancelGrindingAction({ operation }: { operation: MillingOperation }) {
  const t = useTranslations("milling.cancel");
  const machine = useTranslations("milling.machine");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="danger" width="auto" onClick={() => setOpen(true)}>
        <Icon name="x" />
        {machine("cancelGrinding")}
      </Button>

      <CancelDialog
        open={open}
        labels={{
          title: t("title", { number: operation.shipmentNumber }),
          question: t("question"),
          reason: t("reason"),
          confirm: t("confirm"),
          cancelling: t("cancelling"),
          keep: t("keep"),
        }}
        onClose={() => setOpen(false)}
        onConfirm={(values) => cancelGrinding(operation.id, values)}
        onCancelled={() => {
          toast(toasts("grindingCancelled"));
          setOpen(false);
          void revalidator.revalidate();
        }}
      />
    </>
  );
}
