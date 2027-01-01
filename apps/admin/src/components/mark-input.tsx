import { Input } from "@sports/ui";
import { useId } from "react";
import type { MarkType } from "@/lib/mark";

/** The measured result. Only for items that are measured. */
export const MarkInput = ({
  type,
  value,
  onChange,
  invalid,
}: {
  type: MarkType | null | undefined;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) => {
  const id = useId();
  if (!type) return null;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">
        {type === "time" ? "Time" : "Distance in metres"} (optional)
      </label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={type === "time" ? "11.2 or 1:52.3" : "6.42"}
        inputMode={type === "time" ? "text" : "decimal"}
        aria-invalid={invalid}
      />
      {invalid && (
        <p className="text-sm font-medium text-destructive">
          {type === "time"
            ? "Enter seconds, as 11.2, or minutes and seconds, as 1:52.3"
            : "Enter metres, as 6.42"}
        </p>
      )}
    </div>
  );
};
