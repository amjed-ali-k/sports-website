import { useSection } from "@/hooks/use-section";

/** A chest number as it is worn: the department's colour above the number. */
export const Bib = ({
  number,
  sectionId,
  large,
}: {
  number: string | null;
  sectionId: number | null;
  large?: boolean;
}) => {
  const section = useSection(sectionId);
  const label = number || section?.slug || "-";
  return (
    <span
      className={`border-foreground inline-flex shrink-0 flex-col overflow-hidden rounded border-[1.5px] bg-white ${large ? "h-13 w-16" : "h-[42px] w-[50px]"}`}
    >
      <span
        className={large ? "h-3" : "h-2.5"}
        style={{ background: section?.color || "#8a91a0" }}
      />
      <span
        className="display flex grow items-center justify-center font-extrabold"
        style={{ fontSize: (large ? 30 : 23) * Math.min(1, 3.1 / label.length) }}
      >
        {label}
      </span>
    </span>
  );
};
