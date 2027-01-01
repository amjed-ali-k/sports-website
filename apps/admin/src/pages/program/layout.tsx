import { NavLink, Outlet, Link, useParams } from "react-router-dom";
import { useRole } from "@/lib/auth";
import {
  describeProgram,
  programPath,
  useSheet,
  type Kind,
} from "@/lib/programs";

/** The head and tabs that all pages of a program share. */
export const ProgramLayout = ({ kind }: { kind: Kind }) => {
  const id = Number(useParams().itemId);
  const { data, error } = useSheet(kind, id);
  const isManager = useRole("manager");

  if (error) {
    return (
      <>
        <p role="alert" className="mb-4">
          This program could not be loaded. {error.message}
        </p>
        <Link to="/" className="font-semibold underline">
          All programs
        </Link>
      </>
    );
  }
  if (!data) return <p>Loading</p>;

  const { program, entries } = data;
  const path = programPath(program);
  const tabs = [
    { to: path, label: "Scores", end: true },
    { to: `${path}/registrations`, label: `Entries ${entries.length}` },
    { to: `${path}/certificates`, label: "Certificates" },
    ...(isManager
      ? [
          { to: `${path}/reports`, label: "Reports" },
          { to: `${path}/edit`, label: "Edit" },
        ]
      : []),
  ];

  return (
    <>
      <Link to="/" className="text-muted-foreground inline-block pb-1 font-semibold hover:underline">
        {program.eventName}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h1 className="display min-w-0 text-4xl break-words lg:text-[42px]">{program.name}</h1>
        <p className="text-muted-foreground">{describeProgram(program)}</p>
      </div>
      <nav
        aria-label="Program"
        className="mt-3 mb-6 flex gap-4 sm:gap-6 overflow-x-auto border-b"
      >
        {tabs.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className="text-muted-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground hover:text-foreground -mb-px border-b-3 border-transparent py-2.5 whitespace-nowrap aria-[current=page]:font-bold"
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
};
