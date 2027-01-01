import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sports/ui";
import { useFormContext } from "react-hook-form";
import * as z from "zod";

export const programDetailsSchema = z.object({
  startsAt: z.string().nullish(),
  venue: z.string().max(80).nullish(),
  markType: z.enum(["time", "distance"]).nullish(),
});

type ProgramDetails = z.infer<typeof programDetailsSchema>;

// Times are those of the college, also for an admin who is somewhere else.
const toLocal = (iso: string | null | undefined) =>
  iso
    ? new Date(iso)
        .toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" })
        .slice(0, 16)
        .replace(" ", "T")
    : "";
const toIso = (local: string) =>
  local ? new Date(`${local}:00+05:30`).toISOString() : null;

/** When, where and how an item is held, as shown on the public site. */
export const ProgramDetailsFields = () => {
  const { control } = useFormContext<ProgramDetails>();
  return (
    <>
      <FormField
        control={control}
        name="startsAt"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Start time</FormLabel>
            <FormControl>
              <Input
                {...field}
                type="datetime-local"
                value={toLocal(field.value)}
                onChange={(e) => field.onChange(toIso(e.target.value))}
              />
            </FormControl>
            <FormDescription>Shown in the public schedule</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="venue"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Venue</FormLabel>
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value || null)}
                maxLength={80}
                placeholder="e.g., Main ground"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="markType"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Measured by</FormLabel>
            <Select
              value={field.value ?? "none"}
              onValueChange={(value) =>
                field.onChange(value === "none" ? null : value)
              }
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="none">Not measured</SelectItem>
                <SelectItem value="time">Time</SelectItem>
                <SelectItem value="distance">Distance</SelectItem>
              </SelectContent>
            </Select>
            <FormDescription>Used for records</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
};
