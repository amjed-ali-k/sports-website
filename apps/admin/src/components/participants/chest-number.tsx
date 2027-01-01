import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Input, useToast } from "@sports/ui";
import { apiClient } from "@/lib/api";

/** Somebody's number in an event. Pressing it lets you change it. */
export const ChestNumber = ({
  eventId,
  participantId,
  name,
  value,
}: {
  eventId: number;
  participantId: number;
  name: string;
  value: string | null;
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const { toast } = useToast();
  const save = useMutation({
    mutationFn: (chestNo: string) => apiClient.setChestNumber(eventId, participantId, chestNo),
    onSuccess: () => setIsEditing(false),
    onError: (error) =>
      toast({ title: "Not saved", description: error.message, variant: "destructive" }),
  });

  if (!isEditing) {
    return (
      <button
        type="button"
        aria-label={`Chest number of ${name}: ${value ?? "none"}. Change`}
        onClick={() => setIsEditing(true)}
        className={`hover:bg-accent min-h-10 min-w-16 rounded-md border px-2.5 text-left tabular-nums ${value ? "font-semibold" : "text-muted-foreground"}`}
      >
        {value ?? "None"}
      </button>
    );
  }

  const submit = (text: string) => {
    const chestNo = text.trim();
    if (!chestNo || chestNo === value) setIsEditing(false);
    else if (!save.isPending) save.mutate(chestNo);
  };
  return (
    <Input
      autoFocus
      aria-label={`Chest number of ${name}`}
      defaultValue={value ?? ""}
      inputMode="numeric"
      maxLength={12}
      autoComplete="off"
      readOnly={save.isPending}
      onFocus={(e) => e.target.select()}
      // Leaving it after a number was refused gives up the change.
      onBlur={(e) => (save.isError ? setIsEditing(false) : submit(e.target.value))}
      onKeyDown={(e) => {
        if (e.key === "Enter") submit(e.currentTarget.value);
        if (e.key === "Escape") {
          // Not the blur's change either.
          e.currentTarget.value = "";
          setIsEditing(false);
        }
      }}
      className="h-10 w-24"
    />
  );
};
