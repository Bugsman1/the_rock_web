import { useLocale, useTranslations } from "use-intl";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer } from "@/components/ui/Drawer";
import { useCan } from "@/lib/accessContext";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { ProjectId } from "@/lib/projects";
import type { DailyMovement } from "./dailyCash";
import { deleteSpend } from "./dailyCashApi";
import type { DailyCashDrawer } from "./dailyCashQuery";
import { SpendForm } from "./SpendForm";

type DailyCashDrawersProps = {
  project: ProjectId;
  available: number;
  drawer: DailyCashDrawer | undefined;
  spend: DailyMovement | undefined;
  close: () => void;
};

export function DailyCashDrawers({
  project,
  available,
  drawer,
  spend,
  close,
}: DailyCashDrawersProps) {
  const t = useTranslations("dailyCash");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const can = useCan();
  const creating = drawer?.kind === "new" && can("daily_cash", "add");
  const editing = drawer?.kind === "edit" && can("daily_cash", "edit") ? spend : undefined;
  const removing = drawer?.kind === "delete" && can("daily_cash", "delete") ? spend : undefined;

  return (
    <>
      <Drawer
        open={creating || editing !== undefined}
        title={editing === undefined ? t("form.newTitle") : t("form.editTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        {creating || editing !== undefined ? (
          <SpendForm
            key={editing?.id ?? "new"}
            project={project}
            available={available}
            spend={editing}
            onSaved={close}
            onCancel={close}
          />
        ) : null}
      </Drawer>

      <DeleteDrawer
        key={removing?.id ?? "none"}
        open={removing !== undefined}
        title={t("remove.title")}
        question={t("remove.question", {
          description: removing?.description ?? "",
          amount: formatMoney(removing?.amount ?? 0, locale),
          date: removing === undefined ? "" : formatDateTime(removing.at, locale),
        })}
        deletedMessage={toasts("dailySpendDeleted")}
        onDelete={() =>
          removing === undefined
            ? Promise.resolve({ ok: false, reason: undefined })
            : deleteSpend(removing.id)
        }
        onDeleted={close}
        onClose={close}
      />
    </>
  );
}
