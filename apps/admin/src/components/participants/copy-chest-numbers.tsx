import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@sports/ui";
import { apiClient } from "@/lib/api";
import { selectStyle } from "@/lib/events";

type Event = { id: number; name: string; startDate: string };

/** Gives people the numbers they wear in another event. */
export const CopyChestNumbers = ({ event, events }: { event: Event; events: Event[] }) => {
  const others = events
    .filter(({ id }) => id !== event.id)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const [from, setFrom] = useState(others[0]?.id);
  const [replace, setReplace] = useState(false);
  const copy = useMutation({
    mutationFn: () => apiClient.copyChestNumbers(event.id, from, replace),
  });
  const { data, error } = copy;

  return (
    <Dialog onOpenChange={() => copy.reset()}>
      <DialogTrigger asChild>
        <Button variant="outline">Copy chest numbers</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{data ? "Chest numbers copied" : "Copy chest numbers"}</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.same} people have the same number in both events.`
              : `Everyone gets the number in ${event.name} that they have in the other event.`}
          </DialogDescription>
        </DialogHeader>
        {data ? (
          data.different.length > 0 && (
            <div>
              <p className="font-semibold">
                {data.different.length === 1
                  ? "1 person has another number here"
                  : `${data.different.length} people have another number here`}
              </p>
              <ul className="mt-2 max-h-64 divide-y overflow-y-auto border-y">
                {data.different.map(({ name, wanted, chestNo }) => (
                  <li key={wanted} className="flex justify-between gap-4 py-2">
                    <span className="min-w-0 truncate">{name}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {wanted} there, {chestNo ?? "none"} here
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : (
          <div className="grid gap-4">
            <label className="grid gap-1.5">
              <span className="font-semibold">Copy from</span>
              <select
                value={from}
                onChange={(e) => setFrom(Number(e.target.value))}
                className={`${selectStyle} w-full`}
              >
                {others.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                className="accent-primary mt-0.5 size-5 shrink-0"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
              />
              <span>
                Replace numbers people already have here
                <span className="text-muted-foreground block text-sm">
                  Don't do this once the numbers are printed.
                </span>
              </span>
            </label>
            {error && (
              <p role="alert" className="text-destructive font-semibold">
                {error.message}
              </p>
            )}
            <Button size="lg" disabled={copy.isPending} onClick={() => copy.mutate()}>
              {copy.isPending ? "Copying" : "Copy"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
