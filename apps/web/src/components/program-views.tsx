import { NavLink } from "react-router-dom";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Switches between the list of programs and the schedule. */
export const ProgramViews = ({ eventId }: { eventId: number }) => {
  const { t } = useLanguage();
  return (
    <nav className="border-line flex gap-5 border-b px-4">
      {[
        { to: `/${eventId}/items`, label: t.allPrograms },
        { to: `/${eventId}/items/schedule`, label: t.schedule },
      ].map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              "-mb-px flex min-h-11 items-center border-b-3 pt-0.5",
              isActive
                ? "border-ink font-bold"
                : "text-muted hover:text-ink border-transparent"
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
};
