import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { CancelDialog } from "@/components/ui/CancelDialog";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { BackLink } from "@/components/ui/PageHeader";
import { useReplace } from "@/i18n/navigation";
import { useCan } from "@/lib/accessContext";
import { otherPark } from "@/lib/parks";
import { findProject, isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { shipmentsHistoryHref, shipmentsProjectHref } from "@/lib/routes";
import { formatCount, formatMoney } from "@/lib/format";
import { isInProgress } from "@/lib/shipments";
import { ArrivalForm } from "./ArrivalForm";
import { ArrivalsPanel } from "./ArrivalsPanel";
import { BagCountDialog } from "./BagCountDialog";
import type { ShipmentArrival } from "./shipmentArrivals";
import type { BagCountKind } from "./shipmentBagCounts";
import { EditShipmentForm } from "./ShipmentForm";
import {
  cancelShipment,
  deleteArrival,
  deleteParkTransfer,
  getParkTransfers,
  getShipment,
  getVehicleChoices,
} from "./shipmentsApi";
import { ParkTransferForm } from "./ParkTransferForm";
import { ParkTransfersPanel } from "./ParkTransfersPanel";
import type { ParkTransfer } from "./parkTransfers";
import { DebtForm, DebtPanel } from "./DebtForm";
import { ShipmentDetails, ShipmentHeader } from "./ShipmentHeader";
import {
  SkeletonActions,
  SkeletonBar,
  SkeletonDetails,
  SkeletonPanel,
} from "@/components/ui/LoadingDots";

export async function shipmentLoader({ params, request }: LoaderFunctionArgs) {
  const fromHistory = new URL(request.url).searchParams.get("from") === "history";
  const [shipment, projects, vehicles] = await Promise.all([
    getShipment(params.shipment ?? ""),
    getProjects(),
    getVehicleChoices(),
  ]);

  const hasParks = findProject(projects, shipment.project)?.hasUnloadingParks === true;

  return {
    shipment,
    hasParks,
    transfers: hasParks ? await getParkTransfers(shipment.id) : [],
    vehicles,
    fromHistory,
    projects: projects.filter((project) => isInService(project) || project.id === shipment.project),
  };
}

export function ShipmentScreen() {
  const { shipment, fromHistory, projects, vehicles, hasParks, transfers } =
    useLoaderData<typeof shipmentLoader>();
  const parkTransfers = useTranslations("shipments.parkTransfers");
  const parkNames = useTranslations("parks");
  const t = useTranslations("shipments.detail");
  const debtTitle = useTranslations("shipments.debtForm");
  const cancel = useTranslations("shipments.cancel");
  const testBags = useTranslations("shipments.testBags");
  const takenBackBags = useTranslations("shipments.takenBackBags");
  const arrivals = useTranslations("shipments.arrivals");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const locale = useLocale();
  const can = useCan();
  const canEdit = can("shipments", "edit");
  const inProgress = isInProgress(shipment);
  const revalidator = useRevalidator();
  const replace = useReplace();
  const [addingDebt, setAddingDebt] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [arrivalDrawer, setArrivalDrawer] = useState<{
    open: boolean;
    arrival: ShipmentArrival | undefined;
  }>({ open: false, arrival: undefined });
  const [removingArrival, setRemovingArrival] = useState<ShipmentArrival>();
  const [bagCount, setBagCount] = useState<{ kind: BagCountKind; open: boolean }>({
    kind: "testBags",
    open: false,
  });
  const projectName = findProject(projects, shipment.project)?.name ?? "—";
  const [transferring, setTransferring] = useState(false);
  const [removingTransfer, setRemovingTransfer] = useState<ParkTransfer>();
  // The whole shipment moves: every bag carried but those taken back.
  const bagsToMove = shipment.bagCount - shipment.takenBackBags;
  const destination =
    shipment.currentPark === undefined ? undefined : otherPark(shipment.currentPark);
  const canTransfer =
    hasParks &&
    inProgress &&
    bagsToMove > 0 &&
    destination !== undefined &&
    can("shipments", "add");

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink
          href={
            fromHistory
              ? shipmentsHistoryHref(shipment.project)
              : shipmentsProjectHref(shipment.project)
          }
          label={common("back")}
        />
        {(canEdit && inProgress) || canTransfer ? (
          <div className="flex flex-wrap items-center gap-3">
            {canTransfer ? (
              <Button variant="secondary" width="auto" onClick={() => setTransferring(true)}>
                <Icon name="arrow-right" />
                {parkTransfers("button", { park: parkNames(destination) })}
              </Button>
            ) : null}
            {canEdit && inProgress ? (
              <>
                {can("shipments", "add") ? (
                  <Button
                    variant="secondary"
                    width="auto"
                    onClick={() => setArrivalDrawer({ open: true, arrival: undefined })}
                  >
                    <Icon name="plus" />
                    {arrivals("add")}
                  </Button>
                ) : null}
                {shipment.bagCount > 0 ? (
                  <Button
                    variant="secondary"
                    width="auto"
                    onClick={() => setBagCount({ kind: "testBags", open: true })}
                  >
                    <Icon name="packages" />
                    {testBags("button")}
                  </Button>
                ) : null}
                {shipment.remainingBags > 0 || shipment.takenBackBags > 0 ? (
                  <Button
                    variant="secondary"
                    width="auto"
                    onClick={() => setBagCount({ kind: "takenBackBags", open: true })}
                  >
                    <Icon name="shopping-bag" />
                    {takenBackBags("button")}
                  </Button>
                ) : null}
                <Button variant="danger" width="auto" onClick={() => setCancelling(true)}>
                  <Icon name="x" />
                  {cancel("button")}
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <ShipmentHeader shipment={shipment} projectName={projectName} showPark={hasParks} />

      {shipment.arrivals.length === 0 ? null : (
        <ArrivalsPanel
          shipment={shipment}
          editable={canEdit && inProgress}
          onEdit={(arrival) => setArrivalDrawer({ open: true, arrival })}
          onDelete={setRemovingArrival}
        />
      )}

      {transfers.length === 0 ? null : (
        <ParkTransfersPanel
          transfers={transfers}
          onDelete={can("shipments", "delete") ? setRemovingTransfer : undefined}
        />
      )}

      <DebtPanel shipment={shipment} onAddDebt={() => setAddingDebt(true)} />

      <div className="flex flex-col gap-3">
        <h2 className="text-ink text-[18px] font-bold">{t("detailsTitle")}</h2>
        {canEdit ? (
          <EditShipmentForm
            key={`${shipment.firstBagCount}-${shipment.testBags}-${shipment.takenBackBags}-${shipment.arrivals.length}-${transfers.length}`}
            shipment={shipment}
            projects={projects}
            vehicles={vehicles}
            transferred={transfers.length > 0}
            onSaved={() => replace(shipmentsProjectHref(shipment.project))}
          />
        ) : (
          <ShipmentDetails shipment={shipment} projectName={projectName} />
        )}
      </div>

      <BagCountDialog
        key={bagCount.kind}
        shipment={shipment}
        kind={bagCount.kind}
        open={bagCount.open}
        onClose={() => setBagCount({ ...bagCount, open: false })}
        onSaved={() => {
          setBagCount({ ...bagCount, open: false });
          void revalidator.revalidate();
        }}
      />

      <CancelDialog
        open={cancelling}
        labels={{
          title: cancel("title", { number: shipment.shipmentNumber }),
          question: cancel("question"),
          reason: cancel("reason"),
          confirm: cancel("confirm"),
          cancelling: cancel("cancelling"),
          keep: cancel("keep"),
        }}
        onClose={() => setCancelling(false)}
        onConfirm={(values) => cancelShipment(shipment.id, values)}
        onCancelled={() => {
          toast(toasts("shipmentCancelled"));
          setCancelling(false);
          void revalidator.revalidate();
        }}
      />

      <Drawer
        open={arrivalDrawer.open}
        title={
          arrivalDrawer.arrival === undefined
            ? arrivals("addTitle", { number: shipment.shipmentNumber })
            : arrivals("editTitle", {
                number: shipment.shipmentNumber,
                arrival: arrivalDrawer.arrival.number,
              })
        }
        closeLabel={common("close")}
        onClose={() => setArrivalDrawer({ ...arrivalDrawer, open: false })}
      >
        {arrivalDrawer.open ? (
          <ArrivalForm
            key={arrivalDrawer.arrival?.id ?? "new"}
            shipmentId={shipment.id}
            arrival={arrivalDrawer.arrival}
            shipmentUnloadingFare={shipment.unloadingFare}
            vehicles={vehicles}
            hasParks={hasParks}
            currentPark={shipment.currentPark}
            onCancel={() => setArrivalDrawer({ ...arrivalDrawer, open: false })}
            onSaved={() => {
              setArrivalDrawer({ ...arrivalDrawer, open: false });
              void revalidator.revalidate();
            }}
          />
        ) : null}
      </Drawer>

      <DeleteDrawer
        key={removingArrival?.id ?? "none"}
        open={removingArrival !== undefined}
        title={arrivals("deleteTitle")}
        question={arrivals("deleteQuestion", {
          number: removingArrival?.number ?? 0,
          bags: formatCount(removingArrival?.bagCount ?? 0, locale),
        })}
        deletedMessage={toasts("arrivalDeleted")}
        onDelete={() => deleteArrival(removingArrival?.id ?? "")}
        onDeleted={() => {
          setRemovingArrival(undefined);
          void revalidator.revalidate();
        }}
        onClose={() => setRemovingArrival(undefined)}
      />

      <Drawer
        open={transferring && canTransfer}
        title={parkTransfers("title")}
        closeLabel={common("close")}
        onClose={() => setTransferring(false)}
      >
        {transferring && destination !== undefined ? (
          <ParkTransferForm
            shipmentId={shipment.id}
            toPark={destination}
            bagCount={bagsToMove}
            onCancel={() => setTransferring(false)}
            onSaved={() => {
              setTransferring(false);
              void revalidator.revalidate();
            }}
          />
        ) : null}
      </Drawer>

      <DeleteDrawer
        key={`transfer-${removingTransfer?.id ?? "none"}`}
        open={removingTransfer !== undefined}
        title={parkTransfers("deleteTitle")}
        question={parkTransfers("deleteQuestion", {
          cost: formatMoney(removingTransfer?.cost ?? 0, locale),
        })}
        deletedMessage={toasts("parkTransferDeleted")}
        onDelete={() => deleteParkTransfer(removingTransfer?.id ?? "")}
        onDeleted={() => {
          setRemovingTransfer(undefined);
          void revalidator.revalidate();
        }}
        onClose={() => setRemovingTransfer(undefined)}
      />

      <Drawer
        open={addingDebt}
        title={shipment.debt > 0 ? debtTitle("title") : debtTitle("add")}
        closeLabel={common("close")}
        onClose={() => setAddingDebt(false)}
      >
        <DebtForm
          shipment={shipment}
          onCancel={() => setAddingDebt(false)}
          onSaved={() => {
            setAddingDebt(false);
            void revalidator.revalidate();
          }}
        />
      </Drawer>
    </div>
  );
}

export function ShipmentSkeleton() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SkeletonBar className="h-5 w-24" />
        <SkeletonActions count={2} />
      </div>
      <SkeletonDetails count={6} />
      <SkeletonPanel className="h-32" />
      <SkeletonBar className="h-6 w-40" />
      <SkeletonDetails count={9} />
    </>
  );
}
