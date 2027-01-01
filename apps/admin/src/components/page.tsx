import type { ReactNode } from "react";

/** The head of every page, with its actions on the right. */
export const PageHeader = ({
  title,
  children,
  actions,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div className="min-w-0">
      <h1 className="display text-4xl break-words lg:text-[42px]">{title}</h1>
      {children && <p className="text-muted-foreground mt-2">{children}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const SectionHeading = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 pb-2">
    <h2 className="display text-2xl">{title}</h2>
    {children}
  </div>
);

/** Buttons of which one is on. */
export const Segments = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div role="group" aria-label={label} className="bg-muted flex w-fit max-w-full rounded-lg p-1">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
        className="aria-pressed:bg-primary aria-pressed:text-primary-foreground min-h-10 grow rounded-md px-3 font-semibold whitespace-nowrap"
      >
        {option.label}
      </button>
    ))}
  </div>
);
