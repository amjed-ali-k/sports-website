import type { SVGProps } from "react";

const PATHS = {
  home: "M4 11 12 4l8 7v9H4Z",
  search: "M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0ZM15.5 15.5 21 21",
  share: "M12 15V4M7 8.5l5-5 5 5M5 13v7h14v-7",
  back: "m15 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  scores: "M4 6h16M4 12h11M4 18h6",
  programs: "M5 4h14v16H5ZM9 9h6M9 14h6",
  people: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM4 21c0-4.5 3.5-6 8-6s8 1.5 8 6",
  certificate: "M4 4h16v12H4ZM8 9h8M9 16v5l3-2 3 2v-5",
  download: "M12 4v11M7 10.5l5 5 5-5M5 20h14",
  pin: "M12 21c-4-4.5-6-8-6-11a6 6 0 1 1 12 0c0 3-2 6.5-6 11Z",
  bell: "M6 17V11a6 6 0 1 1 12 0v6l2 1H4ZM10 21h4",
  check: "m5 12 5 5L19 7",
  close: "M6 6l12 12M18 6 6 18",
  screen: "M3 5h18v12H3ZM8 21h8",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({
  name,
  size = 24,
  ...props
}: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden="true"
    className="shrink-0"
    {...props}
  >
    <path d={PATHS[name]} />
  </svg>
);
