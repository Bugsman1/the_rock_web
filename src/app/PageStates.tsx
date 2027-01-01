import { isValidElement, useEffect } from "react";
import type { ReactElement } from "react";
import {
  isRouteErrorResponse,
  matchRoutes,
  useLocation,
  useNavigation,
  useRevalidator,
  useRouteError,
} from "react-router";
import type { RouteObject } from "react-router";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Icon } from "@/components/ui/Icon";
import { PageSkeleton } from "@/components/ui/LoadingDots";
import { useDismissToast } from "@/components/ui/Toast";
import { errorKind } from "@/lib/api/client";
import { hasSession } from "@/lib/api/session";
import { pathnameWithoutLocale } from "@/i18n/navigation";
import { DASHBOARD_HREF, LOGIN_HREF } from "@/lib/routes";

const singleProjectSections =
  /^\/(shipments|settlements|milling|refining|employees|cash|park-cash|suppliers|customers|accounting)$/;

export function pageSkeletonFor(
  routes: RouteObject[],
  pathname: string,
  projectScoped = false,
): ReactElement | undefined {
  const page = pathnameWithoutLocale(pathname);
  const target = projectScoped && singleProjectSections.test(page) ? `${page}/projects/0` : page;
  const handle: unknown = matchRoutes(routes, target)?.at(-1)?.route.handle;

  return isValidElement(handle) ? handle : undefined;
}

type LoadingPageProps = {
  routes: RouteObject[];
  pathname: string;
  projectScoped?: boolean;
};

export function LoadingPage({ routes, pathname, projectScoped = false }: LoadingPageProps) {
  const common = useTranslations("common");
  return (
    <PageSkeleton label={common("loading")}>
      {pageSkeletonFor(routes, pathname, projectScoped)}
    </PageSkeleton>
  );
}

export function useNextPathname(): string | undefined {
  const navigation = useNavigation();
  const { pathname } = useLocation();

  return navigation.state === "loading" && navigation.location.pathname !== pathname
    ? navigation.location.pathname
    : undefined;
}

export function FirstLoad({ routes }: { routes: RouteObject[] }) {
  const { pathname } = useLocation();

  return (
    <div className="p-4 md:p-6">
      <LoadingPage routes={routes} pathname={pathname} />
    </div>
  );
}

const errorIcons = {
  notFound: "search",
  forbidden: "shield-lock",
  connection: "wifi-off",
  failed: "refresh",
} as const;

export function PageError() {
  const error = useRouteError();
  const t = useTranslations("errors");
  const revalidator = useRevalidator();
  const signedIn = hasSession(new Date());
  const status = isRouteErrorResponse(error) ? error.status : undefined;
  const kind = errorKind(status);
  const dismissToast = useDismissToast();

  useEffect(() => dismissToast(), [dismissToast]);

  return (
    <div className="flex justify-center px-4 py-12">
      <section
        role="alert"
        className="rounded-card border-line bg-surface shadow-subtle flex w-full max-w-lg flex-col items-center gap-4 border-[1.5px] p-8 text-center"
      >
        <span className="bg-brand-50 text-brand-700 inline-flex size-16 items-center justify-center rounded-full">
          <Icon name={errorIcons[kind]} className="size-8" />
        </span>
        <h1 className="text-ink text-[22px] font-bold">{t(`${kind}.title`)}</h1>
        <p className="text-ink-muted text-[15px] font-semibold">{t(`${kind}.description`)}</p>
        {status === undefined || kind === "connection" ? null : (
          <p className="text-ink-faint text-[13px] font-semibold">
            {t("status", { status: String(status) })}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            variant="primary"
            width="auto"
            disabled={revalidator.state === "loading"}
            onClick={() => void revalidator.revalidate()}
          >
            <Icon name="refresh" />
            {t("retry")}
          </Button>
          <ButtonLink href={signedIn ? DASHBOARD_HREF : LOGIN_HREF} variant="secondary">
            <Icon name="arrow-left" />
            {t("home")}
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
