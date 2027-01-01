import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sports/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sports/ui";
import { Input } from "@sports/ui";
import { Button } from "@sports/ui";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import { FileUpload } from "../file-upload";

const formSchema = z.object({
  fullName: z.string().min(1, "Full name is required"),
  sectionId: z.number().min(1, "Section is required"),
  batch: z.string().min(1, "Batch is required"),
  gender: z.enum(["male", "female"]),
  avatar: z.string().optional(),
  chestNo: z.string().nullish(),
  no: z.string().optional(),
});

interface ParticipantFormProps {
  onSubmit: (data: z.infer<typeof formSchema>) => void | Promise<void>;
  isLoading?: boolean;
}

export function ParticipantForm({ onSubmit, isLoading }: ParticipantFormProps) {
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: "",
      batch: "",
      gender: "male",
      avatar: "",
    },
  });

  const handleSubmit = async (data: z.infer<typeof formSchema>) => {
    await onSubmit(data);
    form.reset({
      batch: data.batch,
      sectionId: data.sectionId,
      gender: data.gender,
      fullName: "",
      avatar: "",
      chestNo: "",
      no: "",
    });
  };
  const image = form.watch("avatar");

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Name</FormLabel>
              <FormControl>
                <Input placeholder="John Doe" {...field} value={field.value ?? ""} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="no"
          render={({ field }) => (
            <FormItem>
              <FormLabel>No</FormLabel>
              <FormControl>
                <Input placeholder="23424" {...field} value={field.value || ""} />
              </FormControl>
              <FormDescription className="text-xs">
                Enter the unique identification number. Eg. Admission no,
                Registration No etc. It can be used to identify participants in
                later events.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="chestNo"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Chest No (Optional)</FormLabel>
              <FormControl>
                <Input placeholder="501" {...field} value={field.value || ""} />
              </FormControl>
              <FormDescription className="text-xs">
                If value is not provided, it will be auto generated
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="sectionId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Department</FormLabel>
              <Select
                onValueChange={(value) => field.onChange(Number(value))}
                value={field.value?.toString() ?? ""}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a department" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {sections.map((section) => (
                    <SelectItem
                      key={section.id}
                      value={section.id?.toString() || ""}
                    >
                      {section.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription className="text-xs">
                {sections.length === 0
                  ? "No departments yet!. Add new section first"
                  : "Select a section/department/branch/trade for the participant."}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="batch"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Batch</FormLabel>
              <FormControl>
                <Input placeholder="EL2024" {...field} value={field.value ?? ""} />
              </FormControl>
              <FormDescription className="text-xs">
                Enter the code of batch. Using codes with{" "}
                <span className="font-bold">passout year </span>
                will better. It can be used to identify participants in later
                events.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="gender"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Gender</FormLabel>
              <Select onValueChange={field.onChange} value={field.value ?? ""}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {image && <img src={image} className="w-full h-24 object-cover" />}
        <FileUpload onFileUpload={({ url }) => form.setValue("avatar", url)} />
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? "Creating..." : "New participant"}
        </Button>
      </form>
    </Form>
  );
}
