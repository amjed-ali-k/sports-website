import type { Section } from "@/hooks/use-data";

const SIZES = {
  sm: { width: 54, height: 46, strip: 11, text: 27 },
  md: { width: 64, height: 52, strip: 12, text: 31 },
  lg: { width: 84, height: 74, strip: 15, text: 46 },
  xl: { width: 270, height: 196, strip: 38, text: 168 },
};

/**
 * The number a participant wears, under the colour of their department. It
 * stands for the person wherever they are listed.
 */
export const Bib = ({
  number,
  section,
  size = "sm",
}: {
  number: string | null;
  section: Section;
  size?: keyof typeof SIZES;
}) => {
  const { width, height, strip, text } = SIZES[size];
  const label = number || "-";
  // Three digits fill the bib. Longer numbers shrink to fit.
  const fontSize = text * Math.min(1, 3.1 / label.length);
  return (
    <span
      className={`text-ink border-ink bg-paper inline-flex shrink-0 flex-col overflow-hidden ${size === "xl" ? "rounded-lg border-2" : "rounded border-[1.5px]"}`}
      style={{ width, height }}
    >
      <span
        className="display flex shrink-0 items-center justify-center truncate px-2"
        style={{
          height: strip,
          background: section.base,
          color: section.text,
          fontSize: 16,
        }}
      >
        {size === "xl" && section.name}
      </span>
      <span
        className="display numeric flex grow items-center justify-center font-extrabold"
        style={{ fontSize }}
      >
        {label}
      </span>
    </span>
  );
};
