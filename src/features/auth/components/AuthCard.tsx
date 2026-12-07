import type { FormEventHandler, ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LoadingDots } from "@/components/ui/LoadingDots";

export function AuthCard({
  title,
  subtitle,
  onSubmit,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="rounded-card bg-surface shadow-card flex w-full max-w-105 flex-col gap-5.5 px-9 py-10"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-ink text-[28px] font-bold">{title}</h1>
        {subtitle === undefined ? null : <p className="text-ink-muted text-[15px]">{subtitle}</p>}
      </div>
      {children}
    </form>
  );
}

export function AuthAlert({ message }: { message: string | undefined }) {
  return message === undefined ? null : (
    <p
      role="alert"
      className="rounded-field bg-danger-100 text-danger-700 px-4 py-3 text-center text-[15px] font-semibold"
    >
      {message}
    </p>
  );
}

export function AuthSubmit({
  busy,
  label,
  busyLabel,
}: {
  busy: boolean;
  label: string;
  busyLabel: string;
}) {
  return busy ? (
    <LoadingDots label={busyLabel} />
  ) : (
    <Button variant="primary" type="submit">
      {label}
      <Icon name="arrow-right" className="size-4.5" />
    </Button>
  );
}
