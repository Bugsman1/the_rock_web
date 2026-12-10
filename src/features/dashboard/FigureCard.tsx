import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { canOpen } from "@/lib/access";
import { useAccess } from "@/lib/accessContext";
import { cn } from "@/lib/cn";

const chipTones = {
  brand: "bg-brand-100 text-brand-700",
  gold: "bg-gold-100 text-gold-700",
  success: "bg-success-100 text-success-700",
  danger: "bg-danger-100 text-danger-700",
  warning: "bg-warning-100 text-warning-700",
} as const;

export type ChipTone = keyof typeof chipTones;

export function IconChip({ icon, tone }: { icon: IconName; tone: ChipTone }) {
  return (
    <span
      className={cn(
        "rounded-action flex h-9 w-9 shrink-0 items-center justify-center",
        chipTones[tone],
      )}
    >
      <Icon name={icon} className="h-4.5 w-4.5" />
    </span>
  );
}

type FigureCardProps = {
  icon: IconName;
  tone: ChipTone;
  title: string;
  link?: { href: string; label: string };
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function FigureCard({
  icon,
  tone,
  title,
  link,
  badge,
  className,
  children,
}: FigureCardProps) {
  const access = useAccess();

  return (
    <section
      className={cn(
        "rounded-card shadow-subtle border-line bg-surface flex min-w-0 flex-col border",
        className,
      )}
    >
      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <IconChip icon={icon} tone={tone} />
          <h2 className="text-ink text-base font-bold">{title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {badge}
          {link !== undefined && canOpen(access, link.href) ? (
            <Link
              href={link.href}
              className="text-brand-700 hover:text-brand-800 inline-flex items-center gap-1.5 text-sm font-semibold"
            >
              {link.label}
              <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-5">{children}</div>
    </section>
  );
}

type FigureProps = {
  label: string;
  value: string;
  zero: boolean;
  icon?: IconName;
  large?: boolean;
  labelClassName?: string;
  valueClassName?: string;
};

export function Figure({
  label,
  value,
  zero,
  icon,
  large = false,
  labelClassName,
  valueClassName,
}: FigureProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt
        className={cn(
          "flex items-center gap-1.5 text-xs font-semibold",
          labelClassName ?? "text-ink-muted",
        )}
      >
        {icon === undefined ? null : <Icon name={icon} className="h-4 w-4" />}
        {label}
      </dt>
      <dd
        className={cn(
          "font-bold tracking-tight tabular-nums",
          large ? "text-2xl" : "text-lg",
          zero ? "text-ink-faint" : (valueClassName ?? "text-ink"),
        )}
      >
        {value}
      </dd>
    </div>
  );
}
