import { useLocale, useTranslations } from "use-intl";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer } from "@/components/ui/Drawer";
import type { Module } from "@/lib/access";
import { useCan } from "@/lib/accessContext";
import type { AccountCategory, AccountDrawer } from "@/lib/accountStatement";
import type { DeleteResult } from "@/lib/api/client";
import { formatDateTime, formatMoney } from "@/lib/format";
import { AccountTransactionForm } from "./AccountTransactionForm";
import type { AccountTransactionApi } from "./AccountTransactionForm";

type AccountTransactionDrawersProps = {
  module: Module;
  drawer: AccountDrawer | undefined;
  categories: readonly AccountCategory[];
  api: AccountTransactionApi & { remove: (id: string) => Promise<DeleteResult> };
  onClose: () => void;
};

function titleKey(drawer: AccountDrawer | undefined) {
  if (drawer?.kind === "transaction") return "editTitle";

  return drawer?.kind === "add" && drawer.type === "income" ? "incomeTitle" : "expenseTitle";
}

export function AccountTransactionDrawers({
  module,
  drawer,
  categories,
  api,
  onClose,
}: AccountTransactionDrawersProps) {
  const t = useTranslations("account.transactions");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const locale = useLocale();
  const can = useCan();
  const edited = drawer?.kind === "transaction" ? drawer.line : undefined;
  const removed = drawer?.kind === "deleteTransaction" ? drawer.line : undefined;
  const type = drawer?.kind === "add" ? drawer.type : edited?.type;
  const open =
    (drawer?.kind === "add" && can(module, "add")) || (edited !== undefined && can(module, "edit"));

  return (
    <>
      <Drawer
        open={open}
        title={t(titleKey(drawer))}
        closeLabel={common("close")}
        onClose={onClose}
      >
        {type === undefined ? null : (
          <AccountTransactionForm
            key={edited?.id ?? type}
            module={module}
            type={type}
            line={edited}
            categories={categories}
            api={api}
            onSaved={onClose}
            onCancel={onClose}
          />
        )}
      </Drawer>

      <DeleteDrawer
        key={removed?.id ?? "none"}
        open={removed !== undefined && can(module, "delete")}
        title={t("removeTitle")}
        question={t("removeQuestion", {
          category: removed?.categoryName ?? "",
          amount: formatMoney(removed?.amount ?? 0, locale),
          date: removed === undefined ? "" : formatDateTime(removed.at, locale),
        })}
        deletedMessage={toasts("accountTransactionDeleted")}
        onDelete={() =>
          removed === undefined
            ? Promise.resolve({ ok: false, reason: undefined })
            : api.remove(removed.id)
        }
        onDeleted={onClose}
        onClose={onClose}
      />
    </>
  );
}
