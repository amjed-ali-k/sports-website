import { useEffect, type ReactNode } from "react";
import { Link, NavLink, Outlet, ScrollRestoration } from "react-router-dom";
import { useEvent } from "@/hooks/use-data";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icons";
import { Empty, LoadError, primary, Skeleton } from "./ui";

/** The site is made for phones, and keeps that shape on larger screens. */
export const Layout = () => (
  <div className="bg-paper mx-auto flex min-h-dvh max-w-[480px] flex-col">
    <Outlet />
    <ScrollRestoration />
  </div>
);

const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-wash";

export const TopBar = ({
  title,
  back,
  action,
}: {
  title: string;
  /** Where the arrow leads. Without it the bar shows a home button. */
  back?: string;
  action?: { icon: IconName; label: string; to?: string; onClick?: () => void };
}) => {
  const { t } = useLanguage();
  useEffect(() => {
    document.title = `${title} | GPTC Perinthalmanna`;
  }, [title]);
  return (
    <header className="bg-paper sticky top-0 z-20 flex items-center gap-1 p-2 py-1.5">
      <Link
        to={back ?? "/"}
        aria-label={back ? t.back : t.home}
        className={iconButton}
      >
        <Icon name={back ? "back" : "home"} />
      </Link>
      <p className="min-w-0 grow truncate text-[17px] font-semibold">{title}</p>
      {action &&
        (action.to ? (
          <Link to={action.to} aria-label={action.label} className={iconButton}>
            <Icon name={action.icon} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            aria-label={action.label}
            className={iconButton}
          >
            <Icon name={action.icon} />
          </button>
        ))}
    </header>
  );
};

export const EventLayout = () => {
  const { t } = useLanguage();
  const { eventId, event, isMissing, error, retry } = useEvent();

  let content: ReactNode = <Outlet />;
  if (!event) {
    content = isMissing ? (
      <NotFound />
    ) : error ? (
      <LoadError retry={retry} />
    ) : (
      <div className="pt-14">
        <Skeleton />
      </div>
    );
  }
  if (isMissing) return content;

  const tabs: { to: string; label: string; icon: IconName; end?: boolean }[] = [
    { to: `/${eventId}`, label: t.scores, icon: "scores", end: true },
    { to: `/${eventId}/items`, label: t.programs, icon: "programs" },
    { to: `/${eventId}/participants`, label: t.participantsTab, icon: "people" },
    { to: `/${eventId}/certificates`, label: t.certificates, icon: "certificate" },
  ];
  return (
    <>
      <main className="grow pb-7">{content}</main>
      <nav className="border-line bg-paper sticky bottom-0 z-20 flex border-t pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ to, label, icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex min-w-0 flex-1 basis-0 flex-col items-center gap-0.5 border-t-3 px-0.5 pt-2 pb-2.5 text-[13px] leading-tight",
                isActive
                  ? "border-ink font-bold"
                  : "text-muted hover:text-ink border-transparent"
              )
            }
          >
            <Icon name={icon} />
            <span className="max-w-full truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
};

export const NotFound = () => {
  const { t } = useLanguage();
  return (
    <main className="grow">
      <Empty
        title={t.notFound}
        action={
          <Link to="/" className={primary}>
            {t.home}
          </Link>
        }
      />
    </main>
  );
};
