import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  FormControl,
  FormDescription,
  Input,
  Switch,
} from "@sports/ui";
import { Form, FormField, FormItem, FormLabel, FormMessage } from "@sports/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sports/ui";
import { useToast } from "@sports/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { apiClient } from "@/lib/api";
import { useParams } from "react-router-dom";
import { iconsList } from "@/components/icon";
import {
  ProgramDetailsFields,
  programDetailsSchema,
} from "@/components/program-details-fields";
import { cn } from "@/lib/utils";
import { useGroupItem } from "@/hooks/use-item";

const itemSchema = z.object({
  status: z.enum(["scheduled", "on-going", "finished"]),
  id: z.number(),
  name: z.string(),
  pointsFirst: z.number(),
  pointsSecond: z.number(),
  pointsThird: z.number(),
  iconName: z.string().nullish(),
  canRegister: z.number(),
  isFinished: z.number(),
  isResultPublished: z.number(),
  maxParticipants: z.number(),
  minParticipants: z.number(),
  ...programDetailsSchema.shape,
});

type ItemFormValues = z.infer<typeof itemSchema>;

export function GroupItemEditPage() {
  const { itemId } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
  });

  const { currentItem, isLoading: itemsLoading } = useGroupItem(itemId);
  
  const { reset } = form;
  useEffect(() => {
    if (currentItem) reset(currentItem);
  }, [currentItem, reset]);

  const mutation = useMutation({
    mutationFn: async (values: ItemFormValues) => {
      if (!currentItem) return;
      const res = await apiClient.updateGroupItem(values.id, {
        ...currentItem,
        ...values,
      });
      if ("error" in res) {
        throw new Error("The program was not saved");
      } else {
        return res;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-items"] });
      toast({
        title: "Success",
        description: "The program was saved",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (values: ItemFormValues) => {
    mutation.mutate(values);
  };

  const isLoading = itemsLoading;
  if (isLoading) return <p>Loading</p>;

  return (
    <div >
      <h2 className="display mb-4 text-2xl">Edit program</h2>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} placeholder="Program name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="pointsFirst"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Points for first</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="pointsSecond"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Points for second</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="pointsThird"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Points for third</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="minParticipants"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Min Participants</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="maxParticipants"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Max Participants</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field} value={Number.isNaN(field.value) ? "" : (field.value ?? "")}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? ""}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select position" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="on-going">On now</SelectItem>
                      <SelectItem value="finished">Finished</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <ProgramDetailsFields />
            <FormField
              control={form.control}
              name="canRegister"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">Registration</FormLabel>
                    <FormDescription>
                      Enable or disable registration for this program
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value == 1}
                      onCheckedChange={(e) => field.onChange(e ? 1 : 0)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="iconName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Icon</FormLabel>
                <FormControl>
                  <div className="flex gap-2 flex-wrap">
                    {iconsList.map(({ name, icon: Icon }) => (
                      <Button
                        key={name}
                        variant="outline"
                        type="button"
                        role="button"
                        className={cn("p-2", {
                          "bg-slate-200 ring-slate-500 ring-2":
                            field.value === name,
                        })}
                        onClick={() => field.onChange(name)}
                        aria-pressed={field.value === name}
                      >
                        <Icon className="size-6" />
                      </Button>
                    ))}
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-fit">
            Save
          </Button>
        </form>
      </Form>
    </div>
  );
}
