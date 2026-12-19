import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { useTranslations } from "use-intl";
import { PageTitle, BackLink } from "@/components/ui/PageHeader";
import { nowAsTimeValue, todayAsInputValue } from "@/lib/datetime";
import { isInService } from "@/lib/projects";
import { getProjects } from "@/lib/projectsApi";
import { SHIPMENTS_HREF, shipmentsProjectHref } from "@/lib/routes";
import { NewShipmentForm } from "./ShipmentForm";
import { getVehicleChoices } from "./shipmentsApi";
import { SkeletonForm, SkeletonHeader } from "@/components/ui/LoadingDots";

export async function newShipmentLoader({ request }: LoaderFunctionArgs) {
  const requested = new URL(request.url).searchParams.get("project");
  const [projects, vehicles] = await Promise.all([getProjects(), getVehicleChoices()]);
  const inService = projects.filter(isInService);

  return {
    vehicles,
    projects: inService,
    project: inService.find((project) => project.id === requested)?.id,
  };
}

export function NewShipmentScreen() {
  const { projects, project, vehicles } = useLoaderData<typeof newShipmentLoader>();
  const t = useTranslations("shipments.form");
  const common = useTranslations("common");
  const backHref = project === undefined ? SHIPMENTS_HREF : shipmentsProjectHref(project);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <div className="flex flex-col gap-3">
        <BackLink href={backHref} label={common("back")} />

        <PageTitle>{t("title")}</PageTitle>
      </div>

      <NewShipmentForm
        defaultArrivalDate={todayAsInputValue()}
        defaultArrivalTime={nowAsTimeValue()}
        projects={projects}
        vehicles={vehicles}
        defaultProject={project}
        backHref={backHref}
      />
    </div>
  );
}

export function NewShipmentSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <SkeletonHeader back />
      <SkeletonForm fields={9} />
    </div>
  );
}
