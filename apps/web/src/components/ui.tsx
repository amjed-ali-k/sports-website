import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Heading = ({
  children,
  aside,
}: {
  children: ReactNode;
  aside?: ReactNode;
}) => (
  <div className="flex items-end gap-2 px-4 pt-7 pb-2.5">
    <h2 className="display grow text-[26px]">{children}</h2>
    {aside && <div className="text-muted text-sm leading-tight">{aside}</div>}
  </div>
);

export const AsideLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="-my-3 inline-block py-3 underline-offset-4 hover:underline">
    {children}
  </Link>
);

export const List = ({ children }: { children: ReactNode }) => (
  <ul className="border-line divide-line divide-y border-y">{children}</ul>
);

export const MoreButton = ({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="hover:bg-wash h-13 w-full font-semibold disabled:opacity-60"
  >
    {children}
  </button>
);

const buttonStyle =
  "inline-flex min-h-13 items-center justify-center gap-2 rounded-lg px-5 py-2 text-[17px] font-semibold text-center disabled:opacity-60";

export const primary = cn(buttonStyle, "bg-ink text-paper hover:bg-ink/90");
export const secondary = cn(buttonStyle, "bg-wash text-ink hover:bg-line");

export const Chip = ({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onClick}
    className={cn(
      "flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold",
      selected ? "bg-ink text-paper" : "bg-wash hover:bg-line"
    )}
  >
    {children}
  </button>
);

export const Flag = ({ color }: { color: string }) => (
  <span className="size-3.5 shrink-0 rounded-xs" style={{ background: color }} />
);

export const Empty = ({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="px-4 py-8">
    <h2 className="display text-[34px]">{title}</h2>
    {children && <p className="mt-2 text-[17px]">{children}</p>}
    {action && <div className="mt-5 flex flex-col">{action}</div>}
  </div>
);

export const LoadError = ({ retry }: { retry: () => void }) => {
  const { t } = useLanguage();
  return (
    <div role="alert" className="px-4 py-8">
      <p className="text-[17px]">{t.loadFailed}</p>
      <button type="button" onClick={retry} className={cn(primary, "mt-4 w-full")}>
        {t.retry}
      </button>
    </div>
  );
};

/** Rows in the size of what is loading, so that nothing jumps afterwards. */
export const Skeleton = ({ rows = 5 }: { rows?: number }) => (
  <div aria-busy="true" className="divide-line divide-y motion-safe:animate-pulse">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex h-[69px] items-center gap-3 px-4">
        <div className="bg-wash h-[46px] w-[54px] rounded" />
        <div className="bg-wash h-5 w-40 rounded" />
      </div>
    ))}
  </div>
);
