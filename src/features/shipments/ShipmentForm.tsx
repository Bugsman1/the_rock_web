import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "use-intl";
import { Drawer, DrawerActions } from "@/components/ui/Drawer";
import { SaveFailureMessage, useSaveFailure } from "@/components/ui/FieldError";
import { useToast } from "@/components/ui/Toast";
import { useCustomerChoices } from "@/components/customers/useCustomerSearch";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { formatCount, formatMoney } from "@/lib/format";
import { findProject } from "@/lib/projects";
import type { Project } from "@/lib/projects";
import { createNewShipmentSchema, isShipmentField, transportMethodKeys } from "./shipments";
import type { NewShipmentValues } from "./shipments";
import { withCurrentVehicles } from "./shipmentVehicles";
import type { VehicleChoice } from "./shipmentVehicles";
import { shipmentFormValues } from "./shipmentDetail";
import type { ShipmentDetail } from "./shipmentDetail";
import { createShipment, updateShipment } from "./shipmentsApi";
import { SavedShipment } from "./InvoicePreview";
import { NewCustomerDrawer, ShipmentClientFields, useNewCustomer } from "./ShipmentClientFields";
import {
  DestinationFields,
  ShipmentArrivalFields,
  TransportCostFields,
} from "./ShipmentFormSections";

type ShipmentFormMode =
  | { kind: "create"; backHref: string }
  | {
      kind: "edit";
      shipmentId: string;
      paid: number;
      testBags: number;
      laterBags: number;
      /** Where its first arrival was unloaded, "" for none. */
      park: string;
      transferred: boolean;
      onSaved: () => void;
    };

type ShipmentFormProps = {
  defaultValues: NewShipmentValues;
  projects: readonly Project[];
  vehicles: readonly VehicleChoice[];
  mode: ShipmentFormMode;
};

type NewShipmentFormProps = {
  defaultArrivalDate: string;
  defaultArrivalTime: string;
  projects: readonly Project[];
  vehicles: readonly VehicleChoice[];
  defaultProject: string | undefined;
  backHref: string;
};

export function NewShipmentForm({
  defaultArrivalDate,
  defaultArrivalTime,
  projects,
  vehicles,
  defaultProject,
  backHref,
}: NewShipmentFormProps) {
  return (
    <ShipmentForm
      defaultValues={{
        customerName: "",
        phone: "",
        arrivalDate: defaultArrivalDate,
        arrivalTime: defaultArrivalTime,
        bagCount: Number.NaN,
        transportMethod: transportMethodKeys[0],
        passengersTransportMethod: "",
        vehicle: "",
        passengersVehicle: "",
        taxPerBag: Number.NaN,
        source: "",
        transportAgency: "",
        driverPhone: "",
        bagFare: Number.NaN,
        passengerCount: Number.NaN,
        passengerFare: Number.NaN,
        unloadingFare: Number.NaN,
        debt: Number.NaN,
        debtNotes: "",
        mill: defaultProject ?? projects[0]?.id ?? "",
        park: "",
        notes: "",
        paidFromDailyCash: false,
      }}
      projects={projects}
      vehicles={vehicles}
      mode={{ kind: "create", backHref }}
    />
  );
}

type EditShipmentFormProps = {
  shipment: ShipmentDetail;
  projects: readonly Project[];
  vehicles: readonly VehicleChoice[];
  transferred?: boolean;
  onSaved: () => void;
};

export function EditShipmentForm({
  shipment,
  projects,
  vehicles,
  transferred = false,
  onSaved,
}: EditShipmentFormProps) {
  return (
    <ShipmentForm
      defaultValues={shipmentFormValues(shipment)}
      projects={projects}
      vehicles={withCurrentVehicles(vehicles, [shipment.vehicle, shipment.passengersVehicle])}
      mode={{
        kind: "edit",
        shipmentId: shipment.id,
        paid: shipment.firstPaid,
        testBags: shipment.testBags,
        laterBags: shipment.bagCount - shipment.firstBagCount,
        park: shipment.park ?? "",
        transferred,
        onSaved,
      }}
    />
  );
}

function hasParks(projects: readonly Project[], id: string): boolean {
  return findProject(projects, id)?.hasUnloadingParks === true;
}

function ShipmentForm({ defaultValues, projects, vehicles, mode }: ShipmentFormProps) {
  const t = useTranslations("shipments.form");
  const common = useTranslations("common");
  const replace = useReplace();
  const locale = useLocale();
  const saveFailure = useSaveFailure();
  const [saved, setSaved] = useState<{ id: string; debtFailed: boolean }>();
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const paid = mode.kind === "edit" ? mode.paid : 0;
  const testBags = mode.kind === "edit" ? mode.testBags : 0;
  const laterBags = mode.kind === "edit" ? mode.laterBags : 0;
  const originalPark = mode.kind === "edit" ? mode.park : "";
  const editing = mode.kind === "edit";
  const can = useCan();
  const paysFromDailyCash = mode.kind === "create" && can("daily_cash", "add");

  const schema = useMemo(
    () =>
      createNewShipmentSchema(
        {
          required: common("validation.required"),
          bagCountInvalid: t("errors.bagCountInvalid"),
          phoneInvalid: common("validation.phoneInvalid"),
          dateInvalid: common("validation.dateInvalid"),
          timeInvalid: common("validation.timeInvalid"),
          amountInvalid: t("errors.amountInvalid"),
          passengerCountInvalid: t("errors.passengerCountInvalid"),
          passengerFareRequired: t("errors.passengerFareRequired"),
          totalBelowPaid: t("errors.totalBelowPaid", { paid: formatMoney(paid, locale) }),
          bagsBelowTest: t("errors.bagsBelowTest", { testBags: formatCount(testBags, locale) }),
          taxAboveFare: t("errors.taxAboveFare"),
        },
        paid,
        testBags,
        laterBags,
        // An older shipment has no park: editing it does not ask for one.
        (mill) => hasParks(projects, mill) && (!editing || originalPark !== ""),
      ),
    [t, common, paid, testBags, laterBags, locale, projects, editing, originalPark],
  );

  const form = useForm<NewShipmentValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues,
  });
  const { handleSubmit, formState, setError, reset } = form;
  const mill = useWatch({ control: form.control, name: "mill" });
  const choices = useCustomerChoices(true, mill);
  const newCustomer = useNewCustomer(form, choices.customers);

  async function onSubmit(values: NewShipmentValues) {
    if (saveFailure.unknown) {
      return;
    }

    saveFailure.clear();

    const phoneTaken = (name: string) => t("errors.phoneTaken", { name });
    // Only a project with parks is sent one; a shipment leaving such a project loses its own.
    const leftParks = originalPark === "" ? undefined : "";
    const park = hasParks(projects, values.mill) ? values.park : leftParks;

    if (mode.kind === "edit") {
      const result = await updateShipment(mode.shipmentId, values, phoneTaken, park);

      if (result.ok) {
        toast(toasts("shipmentUpdated"));
        mode.onSaved();
        return;
      }

      showErrors(result);
      return;
    }

    const result = await createShipment(values, phoneTaken, park);

    if (result.ok) {
      toast(toasts("shipmentAdded"));
      setSaved({ id: result.id, debtFailed: result.debtFailed });
      return;
    }

    showErrors(result);
  }

  function showErrors(result: { fieldErrors: Partial<Record<string, string>>; failed: boolean }) {
    for (const [field, message] of Object.entries(result.fieldErrors)) {
      if (isShipmentField(field)) {
        setError(field, { message });
      }
    }

    saveFailure.report(result);
  }

  return (
    <>
      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-card shadow-subtle border-line bg-surface flex w-full flex-col gap-5 border-[1.5px] p-6"
      >
        <ShipmentClientFields form={form} choices={choices} newCustomer={newCustomer} />
        <ShipmentArrivalFields form={form} vehicles={vehicles} driversLocked={paid > 0} />
        <TransportCostFields
          form={form}
          showDebt={mode.kind === "create"}
          showDailyCashPayment={paysFromDailyCash}
        />
        <DestinationFields
          form={form}
          projects={projects}
          transferred={mode.kind === "edit" && mode.transferred}
        />

        <SaveFailureMessage failure={saveFailure.failure} />

        <DrawerActions
          dirty={formState.isDirty}
          locked={saveFailure.unknown}
          submitting={formState.isSubmitting}
          submitIcon={mode.kind === "edit" ? "circle-check" : "plus"}
          submitLabel={mode.kind === "edit" ? t("saveChanges") : t("submit")}
          savingLabel={t("saving")}
          cancelLabel={common("cancel")}
          sticky={false}
          onCancel={() => {
            if (mode.kind === "edit") {
              reset(defaultValues);
              return;
            }

            replace(mode.backHref);
          }}
        />
      </form>

      {mode.kind === "create" ? (
        <Drawer
          open={saved !== undefined}
          title={t("saved.title")}
          closeLabel={common("close")}
          onClose={() => replace(mode.backHref)}
        >
          {saved === undefined ? null : (
            <SavedShipment
              shipmentId={saved.id}
              debtFailed={saved.debtFailed}
              backHref={mode.backHref}
            />
          )}
        </Drawer>
      ) : null}

      <NewCustomerDrawer newCustomer={newCustomer} project={mill} />
    </>
  );
}
