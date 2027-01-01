import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@sports/ui";
import { Input } from "@sports/ui";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@sports/ui";
import { useToast } from "@sports/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { apiClient } from "../../lib/api";

const orgSchema = z.object({
  name: z.string().min(1, "Organization name is required"),
  description: z.string(),
});

type OrgFormData = z.infer<typeof orgSchema>;

export default function OrganizationsEditForm() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<OrgFormData>({
    resolver: zodResolver(orgSchema),
    defaultValues: { name: "", description: "" },
  });

  const updateSettings = useMutation({
    mutationFn: async (data: OrgFormData) => {
      return apiClient.updateOrganization(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organization"] });
      toast({
        title: "Settings updated",
        description: "Your settings have been updated successfully.",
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

  const { data: organization, isLoading } = useQuery({
    queryKey: ["organization"],
    queryFn: () => apiClient.getOrganization(),
  });

  const { reset } = form;
  useEffect(() => {
    if (organization && !("error" in organization)) {
      reset({
        name: organization.name,
        description: organization.description ?? "",
      });
    }
  }, [organization, reset]);

  function onSubmit(data: OrgFormData) {
    updateSettings.mutate(data);
  }

  if (isLoading) {
    return <div>Loading...</div>;
  }

  return (
    <div className="container mx-auto my-4">
      <Card>
        <CardHeader>
          <CardTitle>Organization Settings</CardTitle>
          <CardDescription>Change organization details here</CardDescription>
        </CardHeader>
        <CardContent>
            <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Organization Name</FormLabel>
                    <FormControl>
                      <Input
                        disabled={isLoading}
                        placeholder="Govt Polytechnic college, Perinthalmanna"
                        {...field} value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>
                      This is institution/organization/college name.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input
                        disabled={isLoading}
                        placeholder="Your description here"
                        {...field} value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>
                      This is public description of your organization.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Button
              type="submit"
              disabled={updateSettings.isPending}
              className="w-full"
            >
              {updateSettings.isPending ? "Saving..." : "Save Settings"}
            </Button>
          </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
