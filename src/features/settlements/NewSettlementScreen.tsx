import { useState } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useTranslations } from "use-intl";
import { Combobox } from "@/components/ui/Combobox";
import { PageLayout } from "@/components/ui/PageHeader";
import { ReadOnlyField } from "@/components/ui/ReadOnlyField";
import { Select } from "@/components/ui/Select";
import { useReplace } from "@/i18n/navigation";
import { useCustomerSearch } from "@/components/customers/useCustomerSearch";
import { getCustomer } from "@/lib/customersApi";
import { isRecordId } from "@/lib/projects";
import {
  newSettlementHref,
  SETTLEMENTS_HREF,
  settlementHref,
  settlementsProjectHref,
} from "@/lib/routes";
import type { ShipmentRecord } from "@/lib/shipments";
import { getShipments } from "@/lib/shipmentsApi";
import { SettlementForm } from "./SettlementForm";
import { isSettlementKind, settlementKinds } from "./settlements";
import type { NewSettlementValues, SettlementKind } from "./settlements";
import { createSettlement } from "./settlementsApi";
import { SkeletonForm, SkeletonHeader } from "@/components/ui/LoadingDots";

export async function newSettlementLoader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const customerParam = search.get("customer") ?? "";
  const projectParam = search.get("project") ?? "";
  const kindParam = search.get("kind") ?? "";
  const kind: SettlementKind = isSettlementKind(kindParam) ? kindParam : "final";
  const customer = isRecordId(customerParam) ? await getCustomer(customerParam) : undefined;

  return {
    customer,
    kind,
    fromProject: isRecordId(projectParam) ? projectParam : undefined,
    shipments:
      customer === undefined
        ? undefined
        : await getShipments(
            kind === "partial"
              ? { customer: customer.id, partiallySettleable: true }
              : { customer: customer.id, settleable: true },
          ),
  };
}

function emptyValues(shipments: readonly ShipmentRecord[]): NewSettlementValues {
  const [onlyShipment] = shipments;

  return {
    shipmentId: shipments.length === 1 && onlyShipment !== undefined ? onlyShipment.id : "",
    grindingCostPerBag: Number.NaN,
    refiningCostPerGram: Number.NaN,
    debt: Number.NaN,
    debtDescription: "",
    testGoldWeight: Number.NaN,
    includesPassengers: true,
    includesDebts: true,
    costsNotReturned: false,
    refiningIds: [],
  };
}

export function NewSettlementScreen() {
  const { customer, kind, fromProject, shipments } = useLoaderData<typeof newSettlementLoader>();
  const t = useTranslations("settlements");
  const toasts = useTranslations("toasts");
  const common = useTranslations("common");
  const replace = useReplace();
  const [customerText, setCustomerText] = useState(customer?.name ?? "");
  const [openedForCustomer] = useState(customer !== undefined);
  const customerSearch = useCustomerSearch(undefined, fromProject);
  const backHref =
    fromProject === undefined ? SETTLEMENTS_HREF : settlementsProjectHref(fromProject);

  async function save(customerId: string, values: NewSettlementValues, savedKind: SettlementKind) {
    const result = await createSettlement(customerId, savedKind, values);

    if (result.ok) {
      replace(settlementHref(result.id));
    }

    return result;
  }

  return (
    <PageLayout backHref={backHref} backLabel={common("back")} title={t("new")}>
      <section className="rounded-card border-line bg-surface shadow-subtle flex flex-col gap-6 border-[1.5px] p-6">
        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
          {openedForCustomer && customer !== undefined ? (
            <ReadOnlyField label={t("fields.customer")} value={customer.name} />
          ) : (
            <Combobox
              id="settlement-customer"
              label={t("fields.customer")}
              required
              placeholder={t("form.customerPlaceholder")}
              value={customerText}
              options={customerSearch.options}
              onChange={(text) => {
                setCustomerText(text);
                customerSearch.onSearch?.(text);
              }}
              onSelect={(option) =>
                replace(
                  newSettlementHref({
                    customer: option.value,
                    partial: kind === "partial",
                    ...(fromProject === undefined ? {} : { project: fromProject }),
                  }),
                )
              }
            />
          )}

          <Select
            id="settlement-kind"
            label={t("fields.kind")}
            required
            value={kind}
            options={settlementKinds.map((value) => ({ value, label: t(`kinds.${value}`) }))}
            onChange={(event) =>
              replace(
                newSettlementHref({
                  ...(customer === undefined ? {} : { customer: customer.id }),
                  ...(fromProject === undefined ? {} : { project: fromProject }),
                  partial: event.target.value === "partial",
                }),
              )
            }
          />
        </div>

        {customer === undefined || shipments === undefined ? null : shipments.length === 0 ? (
          <p className="text-ink-muted text-[15px] font-semibold">
            {t(kind === "partial" ? "form.noPartialShipments" : "form.noShipments")}
          </p>
        ) : (
          <SettlementForm
            key={`${customer.id}-${kind}`}
            kind={kind}
            defaultValues={emptyValues(shipments)}
            shipments={shipments}
            savedMessage={toasts("settlementAdded")}
            submitLabel={t("form.submit")}
            sticky={false}
            onSave={(values, savedKind) => save(customer.id, values, savedKind)}
            onCancel={() => replace(backHref)}
          />
        )}
      </section>
    </PageLayout>
  );
}

export function NewSettlementSkeleton() {
  return (
    <>
      <SkeletonHeader back />
      <SkeletonForm fields={6} />
    </>
  );
}
