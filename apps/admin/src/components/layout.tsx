import { Suspense, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth, useIsLimited, useRole, type Role } from "@/lib/auth";

const MAIN: { to: string; label: string; role?: Role; forAllEvents?: boolean }[] = [
  { to: "/", label: "Programs" },
  { to: "/participants", label: "Participants" },
  { to: "/certificates", label: "Certificates" },
  { to: "/activity", label: "Activity", role: "manager", forAllEvents: true },
];

const SETUP = [
  { to: "/events", label: "Events" },
  { to: "/sections", label: "Departments", forAllEvents: true },
  { to: "/admins", label: "Admins", forAllEvents: true },
  { to: "/settings", label: "Organization", forAllEvents: true },
];

const link =
  "block rounded-lg px-3 py-2.5 hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:font-bold aria-[current=page]:text-primary-foreground";

export default function Layout() {
  const { admin, logout } = useAuth();
  const isManager = useRole("manager");
  const isController = useRole("controller");
  const isLimited = useIsLimited();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[216px_minmax(0,1fr)]">
      <div className="bg-muted lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:p-3.5">
        <div className="flex items-center justify-between py-2 pr-2 pl-4 lg:px-3 lg:py-3">
          <NavLink to="/" onClick={close} className="display text-[26px]">
            Sports admin
          </NavLink>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls="menu"
            onClick={() => setIsOpen(!isOpen)}
            className="min-h-11 rounded-lg px-3 font-semibold lg:hidden"
          >
            {isOpen ? "Close" : "Menu"}
          </button>
        </div>
        <nav
          id="menu"
          className={`${isOpen ? "flex" : "hidden"} grow flex-col gap-0.5 px-2 pb-3 lg:flex lg:p-0`}
        >
          {MAIN.filter(
            ({ role, forAllEvents }) =>
              (!role || isManager) && !(forAllEvents && isLimited)
          ).map(({ to, label }) => (
            <NavLink key={to} to={to} end={to === "/"} onClick={close} className={link}>
              {label}
            </NavLink>
          ))}
          {isController && (
            <>
              <p className="text-muted-foreground px-3 pt-4 pb-1 text-sm">Set up</p>
              {SETUP.filter(({ forAllEvents }) => !(forAllEvents && isLimited)).map(({ to, label }) => (
                <NavLink key={to} to={to} onClick={close} className={link}>
                  {label}
                </NavLink>
              ))}
            </>
          )}
          <div className="mt-4 border-t pt-2 lg:mt-auto">
            <NavLink to="/profile" onClick={close} className={link}>
              <span className="block truncate font-semibold">{admin?.name}</span>
              <span className="block text-sm capitalize">
                {admin?.role.replace("_", " ")}
              </span>
            </NavLink>
            <button
              type="button"
              onClick={logout}
              className="hover:bg-accent w-full rounded-lg px-3 py-2.5 text-left"
            >
              Log out
            </button>
          </div>
        </nav>
      </div>
      <main className="w-full max-w-[1240px] min-w-0 px-4 py-5 lg:px-8 lg:py-7">
        <Suspense fallback={<p>Loading</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
