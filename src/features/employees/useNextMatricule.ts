import { useEffect, useState } from "react";
import type { ProjectId } from "@/lib/projects";
import { isJobTitle } from "./employeeJobs";
import { getNextMatricule } from "./employeesApi";

export function useNextMatricule(
  project: ProjectId,
  job: string,
  creating: boolean,
): string | undefined {
  const [preview, setPreview] = useState<{ job: string; matricule: string | undefined }>();

  useEffect(() => {
    if (!creating || !isJobTitle(job)) {
      return;
    }

    const controller = new AbortController();

    void getNextMatricule(project, job, controller.signal).then((matricule) => {
      if (!controller.signal.aborted) {
        setPreview({ job, matricule });
      }
    });

    return () => controller.abort();
  }, [project, job, creating]);

  return preview?.job === job ? preview.matricule : undefined;
}
