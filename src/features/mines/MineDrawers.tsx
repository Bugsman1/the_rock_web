import { useTranslations } from "use-intl";
import { AccountTransactionDrawers } from "@/components/account/AccountTransactionDrawers";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer, useRouteDrawer } from "@/components/ui/Drawer";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { statementRangeParams } from "@/lib/accountStatement";
import type { AccountCategory, AccountDrawer, StatementRange } from "@/lib/accountStatement";
import { MINES_HREF, mineHref } from "@/lib/routes";
import { MineForm } from "./MineForm";
import type { Mine } from "./mines";
import {
  createMineCategory,
  createMineTransaction,
  deleteMine,
  deleteMineTransaction,
  updateMineTransaction,
} from "./minesApi";

type MineDrawersProps = {
  mine: Mine;
  range: StatementRange;
  drawer: AccountDrawer | undefined;
  categories: readonly AccountCategory[];
};

export function MineDrawers({ mine, range, drawer, categories }: MineDrawersProps) {
  const t = useTranslations("mines");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const can = useCan();
  const replace = useReplace();
  const { close } = useRouteDrawer(mineHref(mine.id, statementRangeParams(range)));

  return (
    <>
      <Drawer
        open={drawer?.kind === "edit" && can("mines", "edit")}
        title={t("form.editTitle")}
        closeLabel={common("close")}
        onClose={close}
      >
        <MineForm mine={mine} onSaved={close} onCancel={close} />
      </Drawer>

      <AccountTransactionDrawers
        module="mines"
        drawer={drawer}
        categories={categories}
        api={{
          create: (values, at, key) => createMineTransaction(mine.id, values, at, key),
          update: (id, values, at) => updateMineTransaction(mine.id, id, values, at),
          createCategory: createMineCategory,
          remove: deleteMineTransaction,
        }}
        onClose={close}
      />

      <DeleteDrawer
        open={drawer?.kind === "delete" && can("mines", "delete")}
        title={t("remove.title")}
        question={t("remove.question", { name: mine.name })}
        deletedMessage={toasts("mineDeleted")}
        onDelete={() => deleteMine(mine.id)}
        onDeleted={() => replace(MINES_HREF)}
        onClose={close}
      />
    </>
  );
}
