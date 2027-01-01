import type { InputHTMLAttributes } from "react";
import { useLanguage } from "@/lib/i18n";
import { Icon } from "./icons";

export const SearchField = (props: InputHTMLAttributes<HTMLInputElement>) => {
  const { t } = useLanguage();
  return (
    <label className="bg-wash focus-within:outline-ink flex h-12 items-center gap-2.5 rounded-lg px-3 focus-within:outline-3">
      <Icon name="search" className="text-muted shrink-0" />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={t.nameOrNumber}
        placeholder={t.nameOrNumber}
        className="placeholder:text-muted h-full min-w-0 grow bg-transparent outline-none"
        {...props}
      />
    </label>
  );
};
