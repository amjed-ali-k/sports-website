import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Section } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { Bib } from "./bib";

/** One participant or group in a list, with their bib and an optional value. */
export const PersonRow = ({
  to,
  number,
  section,
  name,
  detail,
  value,
  valueNote,
  rank,
  quiet,
}: {
  to?: string;
  number: string | null;
  section: Section;
  name: string;
  detail: ReactNode;
  value?: ReactNode;
  valueNote?: ReactNode;
  rank?: number;
  quiet?: boolean;
}) => {
  const content = (
    <>
      {rank !== undefined && (
        <span className="display text-muted w-6 shrink-0 text-center text-2xl">
          {rank}
        </span>
      )}
      <Bib number={number} section={section} />
      <span className="min-w-0 grow">
        <span
          className={cn(
            "block text-[17px] leading-tight font-semibold break-words",
            quiet && "text-muted"
          )}
        >
          {name}
        </span>
        <span className="text-muted mt-0.5 block text-sm leading-tight">
          {detail}
        </span>
      </span>
      {value !== undefined && (
        <span className="shrink-0 text-right">
          <span className="display block text-3xl font-extrabold">{value}</span>
          {valueNote && (
            <span className="text-muted block text-[13px] leading-tight">
              {valueNote}
            </span>
          )}
        </span>
      )}
    </>
  );
  const style = "flex min-h-[68px] items-center gap-3 px-4 py-[11px]";
  return (
    <li>
      {to ? (
        <Link to={to} className={cn(style, "hover:bg-wash")}>
          {content}
        </Link>
      ) : (
        <div className={style}>{content}</div>
      )}
    </li>
  );
};
