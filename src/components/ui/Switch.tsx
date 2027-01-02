import type { ComponentPropsWithoutRef } from "react";

type SwitchProps = Omit<ComponentPropsWithoutRef<"input">, "className" | "id" | "type" | "role"> & {
  id: string;
  label: string;
};

export function Switch({ id, label, ...props }: SwitchProps) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="text-ink-label text-[14px] font-medium">{label}</span>
      <span className="relative inline-flex h-6 w-11 shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          className="peer border-line bg-line-subtle checked:border-brand-700 checked:bg-brand-700 h-6 w-11 cursor-pointer appearance-none rounded-full border-[1.5px] transition-colors"
          {...props}
        />
        <span
          aria-hidden="true"
          className="bg-surface shadow-subtle pointer-events-none absolute start-0.5 top-0.5 size-5 rounded-full transition-all peer-checked:start-5.5"
        />
      </span>
    </label>
  );
}
