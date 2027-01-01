import { startTransition, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useLocale, useTranslations } from "use-intl";
import { useToast } from "@/components/ui/Toast";
import { ActionLink } from "@/components/ui/ActionLink";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DetailList } from "@/components/ui/Cards";
import { DataTable } from "@/components/ui/DataTable";
import type { DataColumn } from "@/components/ui/DataTable";
import { Drawer, DrawerDeleteActions, useRouteDrawer } from "@/components/ui/Drawer";
import { FormError } from "@/components/ui/FieldError";
import { Icon } from "@/components/ui/Icon";
import { PageLayout } from "@/components/ui/PageHeader";
import { Switch } from "@/components/ui/Switch";
import { StatusBadge, TablePanel } from "@/components/ui/TablePanel";
import { useCan } from "@/lib/accessContext";
import { formatCount, formatMoney } from "@/lib/format";
import { grindersOfProject } from "@/lib/projects";
import type { Grinder, Project, ProjectId } from "@/lib/projects";
import { deleteProject, getGrinders, requireProject, setUnloadingParks } from "@/lib/projectsApi";
import { useReplace } from "@/i18n/navigation";
import { matchesSearch } from "@/lib/search";
import {
  deleteProjectHref,
  editProjectHref,
  grinderHref,
  newGrinderHref,
  SETTINGS_PROJECTS_HREF,
  settingsProjectHref,
} from "@/lib/routes";
import {
  SkeletonActions,
  SkeletonDetails,
  SkeletonHeader,
  SkeletonTable,
} from "@/components/ui/LoadingDots";

export async function loadProjectWithGrinders(projectId: string | undefined) {
  const project = await requireProject(projectId ?? "");

  return { project, grinders: grindersOfProject(await getGrinders(project.id), project.id) };
}

export async function projectLoader({ params, request }: LoaderFunctionArgs) {
  const deleting = new URL(request.url).searchParams.get("delete") === "1";

  return { ...(await loadProjectWithGrinders(params.project)), deleting };
}

function DeleteProjectDrawer({ project, open }: { project: Project; open: boolean }) {
  const t = useTranslations("settings.projects.delete");
  const common = useTranslations("common");
  const toasts = useTranslations("toasts");
  const toast = useToast();
  const replace = useReplace();
  const { close } = useRouteDrawer(settingsProjectHref(project.id));
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setDeleting(true);
    setFailed(false);

    if (await deleteProject(project.id)) {
      toast(toasts("projectDeleted"));
      replace(SETTINGS_PROJECTS_HREF);
      return;
    }

    setDeleting(false);
    setFailed(true);
  }

  return (
    <Drawer open={open} title={t("title")} closeLabel={common("close")} onClose={close}>
      <div className="flex flex-col gap-5">
        <p className="text-ink text-[15px] font-semibold">
          {t("question", { name: project.name })}
        </p>
        <p className="text-ink-muted text-[14px] font-semibold">{t("explanation")}</p>

        {failed ? <FormError message={t("failed")} /> : null}

        <DrawerDeleteActions
          deleting={deleting}
          confirmLabel={t("confirm")}
          deletingLabel={t("deleting")}
          cancelLabel={common("cancel")}
          onConfirm={() => void confirm()}
          onCancel={close}
        />
      </div>
    </Drawer>
  );
}

function GrinderTable({
  project,
  all,
  query,
}: {
  project: ProjectId;
  all: readonly Grinder[];
  query: string;
}) {
  const t = useTranslations("settings.grinders");
  const common = useTranslations("common");
  const statuses = useTranslations("activityStatuses");
  const locale = useLocale();
  const canEdit = useCan()("locations", "edit");
  const grinders = all.filter((grinder) =>
    matchesSearch(
      {
        texts: [
          t("machine", { number: formatCount(grinder.number, locale) }),
          String(grinder.number),
          statuses(grinder.status),
        ],
        phone: "",
      },
      query,
    ),
  );

  const machine = (grinder: Grinder) =>
    t("machine", { number: formatCount(grinder.number, locale) });
  const columns: DataColumn<Grinder>[] = [
    { key: "number", header: t("fields.number"), className: "text-ink font-bold", cell: machine },
    {
      key: "status",
      header: t("fields.status"),
      cell: (grinder) => <StatusBadge label={statuses(grinder.status)} />,
    },
  ];

  if (canEdit) {
    columns.push({
      key: "action",
      header: t("fields.action"),
      hideHeader: true,
      align: "end",
      cell: (grinder) => (
        <ActionLink
          href={grinderHref(project, grinder.id)}
          icon="pencil"
          ariaLabel={t("editLabel", { number: formatCount(grinder.number, locale) })}
        >
          {t("edit")}
        </ActionLink>
      ),
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={grinders}
      rowKey={(grinder) => grinder.id}
      empty={all.length === 0 ? t("empty") : common("noMatch")}
    />
  );
}

function UnloadingParksSwitch({ project }: { project: Project }) {
  const t = useTranslations("settings.projects");
  const toasts = useTranslations("toasts");
  const common = useTranslations("common");
  const toast = useToast();
  const { revalidate } = useRevalidator();
  const [saving, setSaving] = useState<boolean>();

  async function change(on: boolean) {
    setSaving(on);

    if (await setUnloadingParks(project.id, on)) {
      toast(toasts("projectUpdated"));
      // Also brings the park cash into the menu, or takes it out.
      await revalidate();
    } else {
      toast(common("saveFailed"), "danger");
    }

    // In the same transition as the reloaded project, so the switch never flicks back.
    startTransition(() => setSaving(undefined));
  }

  return (
    <div className="rounded-field border-line bg-surface flex items-center border-[1.5px] px-4">
      <Switch
        id="project-unloading-parks"
        label={t("fields.unloadingParks")}
        checked={saving ?? project.hasUnloadingParks === true}
        disabled={saving !== undefined}
        onChange={(event) => void change(event.target.checked)}
      />
    </div>
  );
}

export function ProjectSettingsScreen() {
  const { project, grinders, deleting } = useLoaderData<typeof projectLoader>();
  const t = useTranslations("settings");
  const common = useTranslations("common");
  const statuses = useTranslations("activityStatuses");
  const locale = useLocale();
  const can = useCan();
  const [query, setQuery] = useState("");

  return (
    <PageLayout
      backHref={SETTINGS_PROJECTS_HREF}
      backLabel={common("back")}
      title={common("projectTitle", { name: project.name })}
      action={
        <>
          {can("locations", "edit") ? (
            <UnloadingParksSwitch key={project.id} project={project} />
          ) : null}
          {can("locations", "delete") ? (
            <ButtonLink href={deleteProjectHref(project.id)} variant="danger">
              <Icon name="trash" />
              {t("projects.delete.open")}
            </ButtonLink>
          ) : null}
          {can("locations", "edit") ? (
            <ButtonLink href={editProjectHref(project.id)} variant="secondary">
              <Icon name="pencil" />
              {t("projects.edit")}
            </ButtonLink>
          ) : null}
          {can("locations", "add") ? (
            <ButtonLink href={newGrinderHref(project.id)} variant="primary">
              <Icon name="plus" />
              {t("grinders.new")}
            </ButtonLink>
          ) : null}
        </>
      }
    >
      <section className="rounded-card border-line bg-surface shadow-subtle border-[1.5px] p-6">
        <DetailList
          items={[
            { label: t("projects.fields.name"), value: project.name },
            { label: t("projects.fields.status"), value: statuses(project.status) },
            {
              label: t("projects.fields.capital"),
              value: formatMoney(project.capital, locale),
            },
          ]}
        />
      </section>

      <TablePanel
        title={t("grinders.title")}
        search={{
          label: common("searchIn", { list: t("grinders.title") }),
          placeholder: common("searchList"),
          value: query,
          onChange: setQuery,
        }}
      >
        <GrinderTable project={project.id} all={grinders} query={query} />
      </TablePanel>

      <DeleteProjectDrawer project={project} open={deleting && can("locations", "delete")} />
    </PageLayout>
  );
}

export function ProjectSettingsSkeleton() {
  return (
    <>
      <SkeletonHeader back>
        <SkeletonActions count={4} />
      </SkeletonHeader>
      <SkeletonDetails count={6} />
      <SkeletonTable columns={4} />
    </>
  );
}
