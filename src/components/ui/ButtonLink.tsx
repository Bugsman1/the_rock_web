import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Link, useLinkStatus } from "@/i18n/navigation";
import { LoadingDots } from "./LoadingDots";
import { buttonClasses } from "./buttonClasses";
import type { ButtonVariant, ButtonWidth } from "./buttonClasses";

type ButtonLinkProps = {
  href: string;
  variant: ButtonVariant;
  width?: ButtonWidth;
  children: ReactNode;
  /** For a link to the same page with another query that changes what it shows, not a drawer. */
  samePage?: boolean;
};

export function ButtonLink({
  href,
  variant,
  width = "auto",
  children,
  samePage = false,
}: ButtonLinkProps) {
  const common = useTranslations("common");
  const { pending, opensDrawer } = useLinkStatus(href);

  return (
    <Link
      href={href}
      opensDrawer={opensDrawer && !samePage}
      aria-disabled={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
      className={buttonClasses(variant, width)}
    >
      {pending ? <LoadingDots label={common("loading")} compact /> : children}
    </Link>
  );
}
