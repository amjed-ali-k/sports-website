import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(input: string | number): string {
  const date = new Date(input);
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** The certificate as a PDF. With `?bg=false` it is for prepared paper. */
export const certificatePdf = (key: string) =>
  `${import.meta.env.VITE_CERT_IMAGE_URL}/cert/${key}/certificate.pdf`;
