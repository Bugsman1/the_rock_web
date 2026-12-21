import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { Checkbox } from "@/components/ui/Checkbox";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { FieldError } from "@/components/ui/FieldError";
import { formatCount, formatDateTime, formatQuantity } from "@/lib/format";
import { parseGrinderCode } from "@/lib/projects";
import type { RefiningOperation } from "@/lib/refining";
import { chosenRefiningsTotals } from "./settlements";
import { getRefiningsToSettle } from "./settlementsApi";

type RefiningsState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; refinings: readonly RefiningOperation[] };

type SettlementRefiningsProps = {
  shipmentId: string;
  chosenIds: readonly string[];
  error: string | undefined;
  onChange: (ids: string[]) => void;
};

export function SettlementRefinings({
  shipmentId,
  chosenIds,
  error,
  onChange,
}: SettlementRefiningsProps) {
  const t = useTranslations("settlements.refinings");
  const locale = useLocale();
  const [state, setState] = useState<RefiningsState>({ status: "loading" });

  useEffect(() => {
    let current = true;

    getRefiningsToSettle(shipmentId).then(
      (refinings) => {
        if (current) {
          setState({ status: "ready", refinings });
        }
      },
      () => {
        if (current) {
          setState({ status: "failed" });
        }
      },
    );

    return () => {
      current = false;
    };
  }, [shipmentId]);

  if (state.status === "loading") {
    return <p className="text-ink-muted text-[14px] font-semibold">{t("loading")}</p>;
  }

  if (state.status === "failed") {
    return (
      <p role="alert" className="text-danger-700 text-[14px] font-semibold">
        {t("failed")}
      </p>
    );
  }

  const { refinings } = state;
  const allChosen = refinings.length > 0 && chosenIds.length === refinings.length;
  const totals = chosenRefiningsTotals(refinings, chosenIds);
  const machineName = (code: string) => {
    const machine = parseGrinderCode(code);

    return machine === undefined
      ? code
      : t("machineNumber", { number: formatCount(machine.number, locale) });
  };

  function toggle(id: string, chosen: boolean) {
    onChange(chosen ? [...chosenIds, id] : chosenIds.filter((chosenId) => chosenId !== id));
  }

  const columns: DataColumn<RefiningOperation>[] = [
    {
      key: "choose",
      header: t("chooseAll"),
      hideHeader: true,
      interactive: true,
      cell: (refining) => (
        <Checkbox
          id={`settlement-refining-${refining.id}`}
          label={t("choose", { machine: machineName(refining.grinderCode) })}
          hideLabel
          checked={chosenIds.includes(refining.id)}
          onChange={(event) => toggle(refining.id, event.target.checked)}
        />
      ),
    },
    {
      key: "refinedAt",
      header: t("refinedAt"),
      className: "text-ink-muted font-semibold",
      cell: (refining) => formatDateTime(refining.refinedAt, locale),
    },
    {
      key: "machine",
      header: t("machine"),
      className: "text-ink font-semibold",
      cell: (refining) => machineName(refining.grinderCode),
    },
    {
      key: "bags",
      header: t("bags"),
      align: "end",
      className: "text-ink font-bold",
      cell: (refining) => formatCount(refining.bags, locale),
    },
    {
      key: "gold",
      header: t("gold"),
      align: "end",
      className: "text-ink font-bold",
      cell: (refining) => formatQuantity(refining.goldWithoutMaterial ?? 0, locale),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3 md:col-span-2 lg:col-span-3">
      {refinings.length > 0 ? (
        <Checkbox
          id="settlement-refinings-all"
          label={t("chooseAll")}
          checked={allChosen}
          onChange={(event) =>
            onChange(event.target.checked ? refinings.map((refining) => refining.id) : [])
          }
        />
      ) : null}
      <DataTable
        columns={columns}
        rows={refinings}
        rowKey={(refining) => refining.id}
        empty={t("empty")}
      />
      <p className="text-ink text-[14px] font-bold">
        {t("chosen", {
          bags: formatCount(totals.bags, locale),
          gold: formatQuantity(totals.gold, locale),
        })}
      </p>
      <FieldError id="settlement-refinings-error" message={error} />
    </div>
  );
}
