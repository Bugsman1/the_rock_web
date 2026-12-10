import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const DOT_DELAYS = ["0s", "0.2s", "0.4s"] as const;

export function LoadingDots({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn(
        "animate-rise-in flex items-center justify-center",
        compact ? "gap-1.5" : "h-13 gap-3",
      )}
    >
      {DOT_DELAYS.map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: delay }}
          className={cn(
            "animate-pulse-dot rounded-full bg-current",
            compact ? "size-2" : "bg-brand-700 size-3.5",
          )}
        />
      ))}
    </span>
  );
}

export function DrawerFormSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-5">
      {repeat(4, (field) => (
        <SkeletonField key={field} />
      ))}
      <SkeletonActions count={2} />
    </div>
  );
}

const panel = "rounded-card border-line bg-surface border-[1.5px]";

function repeat(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, index) => render(index));
}

export function PageSkeleton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-6">
      {children}
    </div>
  );
}

export function SkeletonBar({ className }: { className: string }) {
  return <div className={cn("bg-line-subtle rounded-lg", className)} />;
}

export function SkeletonPanel({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn(panel, className)}>{children}</div>;
}

export function SkeletonActions({ count }: { count: number }) {
  return (
    <div className="flex flex-wrap gap-3">
      {repeat(count, (action) => (
        <SkeletonBar key={action} className="h-13 w-40" />
      ))}
    </div>
  );
}

type SkeletonHeaderProps = {
  back?: boolean;
  description?: boolean;
  stats?: number;
  children?: ReactNode;
};

export function SkeletonHeader({
  back = false,
  description = false,
  stats = 0,
  children,
}: SkeletonHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      {back ? <SkeletonBar className="h-5 w-24" /> : null}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <SkeletonBar className="h-8 w-56" />
          {description ? <SkeletonBar className="h-4 w-72 max-w-full" /> : null}
          {stats === 0 ? null : (
            <div className="flex flex-wrap gap-6">
              {repeat(stats, (stat) => (
                <SkeletonBar key={stat} className="h-5 w-32" />
              ))}
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function SkeletonStats({ count, className }: { count: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-4", className)}>
      {repeat(count, (stat) => (
        <div key={stat} className="flex flex-col gap-2">
          <SkeletonBar className="h-3 w-20" />
          <SkeletonBar className="h-6 w-24" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 2, children }: { count?: number; children: ReactNode }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {repeat(count, (card) => (
        <SkeletonPanel key={card} className="flex flex-col gap-5 p-6">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBar className="h-6 w-40" />
            <SkeletonBar className="h-5 w-28" />
          </div>
          {children}
        </SkeletonPanel>
      ))}
    </div>
  );
}

export function SkeletonKpis({ count, className }: { count: number; className: string }) {
  return (
    <div className={cn("grid gap-4", className)}>
      {repeat(count, (kpi) => (
        <SkeletonPanel key={kpi} className="flex items-center gap-4 p-4">
          <SkeletonBar className="size-12 shrink-0 rounded-full" />
          <div className="flex flex-col gap-2">
            <SkeletonBar className="h-3 w-24" />
            <SkeletonBar className="h-6 w-16" />
          </div>
        </SkeletonPanel>
      ))}
    </div>
  );
}

type SkeletonTableProps = {
  rows?: number;
  columns?: number;
  search?: boolean;
};

export function SkeletonTable({ rows = 6, columns = 4, search = false }: SkeletonTableProps) {
  return (
    <SkeletonPanel className="overflow-hidden">
      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] p-4">
        <SkeletonBar className="h-5 w-40" />
        {search ? <SkeletonBar className="h-11 w-full sm:w-72" /> : null}
      </div>
      <div className="bg-surface-page flex gap-6 px-4 py-3">
        {repeat(columns, (column) => (
          <SkeletonBar key={column} className="h-3 flex-1" />
        ))}
      </div>
      {repeat(rows, (row) => (
        <div key={row} className="border-line-subtle flex h-12 items-center gap-6 border-b px-4">
          {repeat(columns, (cell) => (
            <SkeletonBar key={cell} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </SkeletonPanel>
  );
}

export function SkeletonTabs({ count }: { count: number }) {
  return (
    <div className="border-line flex gap-2 border-b-[1.5px] pb-2">
      {repeat(count, (tab) => (
        <SkeletonBar key={tab} className="h-9 w-28" />
      ))}
    </div>
  );
}

export function SkeletonDetails({ count }: { count: number }) {
  return (
    <SkeletonPanel className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
      {repeat(count, (item) => (
        <div key={item} className="flex flex-col gap-2">
          <SkeletonBar className="h-3 w-20" />
          <SkeletonBar className="h-5 w-32" />
        </div>
      ))}
    </SkeletonPanel>
  );
}

function SkeletonField() {
  return (
    <div className="flex flex-col gap-1.5">
      <SkeletonBar className="h-4 w-28" />
      <SkeletonBar className="h-12 w-full" />
    </div>
  );
}

export function SkeletonForm({ fields }: { fields: number }) {
  return (
    <SkeletonPanel className="flex flex-col gap-6 p-6">
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
        {repeat(fields, (field) => (
          <SkeletonField key={field} />
        ))}
      </div>
      <SkeletonActions count={2} />
    </SkeletonPanel>
  );
}
