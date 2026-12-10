import { useState } from "react";
import { useRevalidator } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { ActionButton, ActionLink } from "@/components/ui/ActionLink";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/TablePanel";
import { useToast } from "@/components/ui/Toast";
import { languageName } from "@/i18n/languageName";
import { useCan } from "@/lib/accessContext";
import { formatDate, formatDateTime } from "@/lib/format";
import { settingsReportsHref } from "@/lib/routes";
import type { ReportDelivery, ReportSchedule } from "./reportSchedules";
import { sendReportSchedule } from "./reportSchedulesApi";

export function scheduleLabel(schedule: ReportSchedule): string {
  return schedule.name === "" ? schedule.phone : schedule.name;
}

function SendNowButton({ schedule }: { schedule: ReportSchedule }) {
  const t = useTranslations("settings.reports");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function send() {
    setBusy(true);
    setFailure(undefined);
    const result = await sendReportSchedule(schedule.id);
    setBusy(false);

    if (result.ok) {
      toast(toasts("reportScheduleSent"));
      await revalidate();
      return;
    }

    setFailure(result.reason ?? t("sendFailed"));
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <ActionButton
        icon="player-play"
        ariaLabel={t("sendLabel", { name: scheduleLabel(schedule) })}
        busy={busy}
        onClick={() => void send()}
      >
        {t("send")}
      </ActionButton>
      {failure === undefined ? null : (
        <p role="alert" className="text-danger-700 text-[13px] font-semibold whitespace-normal">
          {failure}
        </p>
      )}
    </div>
  );
}

export function ScheduleTable({ schedules }: { schedules: readonly ReportSchedule[] }) {
  const t = useTranslations("settings.reports");
  const locale = useLocale();
  const can = useCan();
  const canEdit = can("report_schedules", "edit");
  const canDelete = can("report_schedules", "delete");
  const columns: DataColumn<ReportSchedule>[] = [
    {
      key: "name",
      header: t("fields.name"),
      className: "text-ink font-bold",
      cell: (schedule) => <span dir="auto">{schedule.name === "" ? "—" : schedule.name}</span>,
    },
    {
      key: "phone",
      header: t("fields.phone"),
      className: "text-ink font-semibold",
      cell: (schedule) => <span dir="ltr">{schedule.phone}</span>,
    },
    {
      key: "time",
      header: t("fields.time"),
      className: "text-ink font-bold",
      cell: (schedule) => <span dir="ltr">{schedule.time}</span>,
    },
    {
      key: "weekdays",
      header: t("fields.weekdays"),
      className: "text-ink-muted font-semibold",
      cell: (schedule) =>
        schedule.date !== undefined
          ? formatDate(schedule.date, locale)
          : schedule.weekdays.length === 0
            ? t("everyDay")
            : schedule.weekdays.map((day) => t(`weekdays.${day}`)).join(", "),
    },
    {
      key: "projects",
      header: t("fields.projects"),
      className: "text-ink-muted font-semibold",
      cell: (schedule) =>
        schedule.projects.length === 0 ? t("allProjects") : schedule.projectNames.join(", "),
    },
    {
      key: "language",
      header: t("fields.language"),
      className: "text-ink-muted font-semibold",
      cell: (schedule) => languageName(schedule.language),
    },
    {
      key: "next",
      header: t("fields.nextSend"),
      className: "text-ink font-semibold",
      cell: (schedule) =>
        schedule.nextSendAt === undefined ? "—" : formatDateTime(schedule.nextSendAt, locale),
    },
    {
      key: "enabled",
      header: t("fields.status"),
      cell: (schedule) => (
        <StatusBadge
          label={schedule.enabled ? t("on") : t("off")}
          tone={schedule.enabled ? "success" : "neutral"}
        />
      ),
    },
  ];

  if (canEdit || canDelete) {
    columns.push({
      key: "actions",
      header: t("fields.actions"),
      align: "center",
      interactive: true,
      cell: (schedule) => (
        <div className="flex items-start justify-center gap-2 whitespace-nowrap">
          {canEdit ? <SendNowButton schedule={schedule} /> : null}
          {canEdit ? (
            <ActionLink
              href={settingsReportsHref({ edit: schedule.id })}
              icon="pencil"
              ariaLabel={t("editLabel", { name: scheduleLabel(schedule) })}
            >
              {t("edit")}
            </ActionLink>
          ) : null}
          {canDelete ? (
            <ActionLink
              href={settingsReportsHref({ remove: schedule.id })}
              icon="trash"
              tone="danger"
              ariaLabel={t("deleteLabel", { name: scheduleLabel(schedule) })}
            >
              {t("delete")}
            </ActionLink>
          ) : null}
        </div>
      ),
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={schedules}
      rowKey={(schedule) => schedule.id}
      empty={t("empty")}
    />
  );
}

export function DeliveryTable({ deliveries }: { deliveries: readonly ReportDelivery[] }) {
  const t = useTranslations("settings.reports");
  const locale = useLocale();
  const columns: DataColumn<ReportDelivery>[] = [
    {
      key: "at",
      header: t("deliveries.at"),
      className: "text-ink font-semibold",
      cell: (delivery) => formatDateTime(delivery.dueAt, locale),
    },
    {
      key: "schedule",
      header: t("deliveries.schedule"),
      className: "text-ink font-bold",
      cell: (delivery) => <span dir="auto">{delivery.scheduleName}</span>,
    },
    {
      key: "project",
      header: t("deliveries.project"),
      className: "text-ink font-semibold",
      cell: (delivery) => delivery.projectName,
    },
    {
      key: "phone",
      header: t("fields.phone"),
      className: "text-ink-muted font-semibold",
      cell: (delivery) => <span dir="ltr">{delivery.phone}</span>,
    },
    {
      key: "how",
      header: t("deliveries.how"),
      className: "text-ink-muted font-semibold",
      cell: (delivery) => (delivery.byHand ? t("deliveries.byHand") : t("deliveries.scheduled")),
    },
    {
      key: "status",
      header: t("fields.status"),
      cell: (delivery) => (
        <StatusBadge
          label={delivery.sent ? t("deliveries.sent") : t("deliveries.failed")}
          tone={delivery.sent ? "success" : "danger"}
        />
      ),
    },
    {
      key: "error",
      header: t("deliveries.error"),
      className: "text-danger-700 font-semibold",
      cell: (delivery) => (delivery.error === "" ? "—" : <span dir="auto">{delivery.error}</span>),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={deliveries}
      rowKey={(delivery) => delivery.id}
      empty={t("deliveries.empty")}
    />
  );
}
