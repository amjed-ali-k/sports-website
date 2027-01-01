import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  useToast,
} from "@sports/ui";
import { PageHeader, Segments } from "@/components/page";
import { apiClient } from "@/lib/api";
import { useAuth, useRole, type Role } from "@/lib/auth";
import { selectStyle } from "@/lib/events";

type Admin = Awaited<ReturnType<typeof apiClient.getAdmins>>[number];

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "rep", label: "Rep", hint: "Adds entries. Sees scores but can't change them." },
  {
    value: "manager",
    label: "Manager",
    hint: "Also marks attendance, changes programs and sees the activity.",
  },
  {
    value: "controller",
    label: "Controller",
    hint: "Also enters places and changes events.",
  },
  { value: "super_admin", label: "Super admin", hint: "Also manages other super admins." },
];
const ROLE_LABEL = Object.fromEntries(ROLES.map(({ value, label }) => [value, label]));

export default function AdminsPage() {
  const { admin: me } = useAuth();
  const isSuperAdmin = useRole("super_admin");
  const { toast } = useToast();
  /** The admin in the form; null for a new one. */
  const [editing, setEditing] = useState<Admin | null>();
  const { data: admins, error } = useQuery({
    queryKey: ["admins"],
    queryFn: () => apiClient.getAdmins(),
  });
  const { data: events = [] } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiClient.getEvents(),
  });

  const setDisabled = useMutation({
    mutationFn: ({ id, isDisabled }: { id: number; name: string; isDisabled: boolean }) =>
      apiClient.updateAdmin(id, { isDisabled }),
    onSuccess: (_, { name, isDisabled }) =>
      toast({
        title: isDisabled
          ? `${name} is signed out and can't log in`
          : `${name} can log in again`,
      }),
    onError: (e) =>
      toast({ title: "Not changed", description: e.message, variant: "destructive" }),
  });

  if (error) return <p role="alert">The admins could not be loaded. {error.message}</p>;
  if (!admins) return <p>Loading</p>;

  const sorted = [...admins].sort(
    (a, b) =>
      Number(!!a.disabledAt) - Number(!!b.disabledAt) || a.name.localeCompare(b.name)
  );
  const nameEvents = (ids: number[] | null) =>
    !ids
      ? "All events"
      : ids.map((id) => events.find((event) => event.id === id)?.name).filter(Boolean).join(", ") ||
        "No event";

  return (
    <>
      <PageHeader
        title="Admins"
        actions={<Button onClick={() => setEditing(null)}>New admin</Button>}
      >
        Who can log in here, and what they can change.
      </PageHeader>

      <ul className="divide-y border-y">
        {sorted.map((admin) => {
          const canManage = me?.id !== admin.id && (isSuperAdmin || admin.role !== "super_admin");
          return (
            <li
              key={admin.id}
              className="grid items-center gap-x-6 gap-y-2 py-3.5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_190px]"
            >
              <div className={`min-w-0 ${admin.disabledAt ? "text-muted-foreground" : ""}`}>
                <p className="font-semibold">
                  {admin.name}
                  {me?.id === admin.id && " (you)"}
                  {admin.disabledAt && (
                    <span className="text-destructive ml-2.5 text-sm">Disabled</span>
                  )}
                </p>
                <p className="text-muted-foreground truncate">{admin.email}</p>
              </div>
              <div className="min-w-0">
                <p>{ROLE_LABEL[admin.role]}</p>
                <p className="text-muted-foreground text-sm">{nameEvents(admin.eventIds)}</p>
              </div>
              {canManage && (
                <div className="flex gap-2 md:justify-end">
                  <Button
                    variant="outline"
                    aria-label={`Edit ${admin.name}`}
                    onClick={() => setEditing(admin)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={`${admin.disabledAt ? "Enable" : "Disable"} ${admin.name}`}
                    disabled={setDisabled.isPending}
                    onClick={() =>
                      setDisabled.mutate({
                        id: admin.id,
                        name: admin.name,
                        isDisabled: !admin.disabledAt,
                      })
                    }
                  >
                    {admin.disabledAt ? "Enable" : "Disable"}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Dialog open={editing !== undefined} onOpenChange={() => setEditing(undefined)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          {editing !== undefined && (
            <AdminForm
              admin={editing}
              events={events}
              roles={ROLES.filter(({ value }) => isSuperAdmin || value !== "super_admin")}
              onDone={() => setEditing(undefined)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const AdminForm = ({
  admin,
  events,
  roles,
  onDone,
}: {
  admin: Admin | null;
  events: { id: number; name: string; startDate: string }[];
  roles: typeof ROLES;
  onDone: () => void;
}) => {
  const { toast } = useToast();
  const [role, setRole] = useState<Role>(admin?.role ?? "rep");
  const [isLimited, setIsLimited] = useState(!!admin?.eventIds);
  const [eventIds, setEventIds] = useState(admin?.eventIds ?? []);
  const canLimit = role !== "super_admin";

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const values = {
        name: String(form.get("name")).trim(),
        email: String(form.get("email")).trim(),
        role,
        eventIds: canLimit && isLimited ? eventIds : null,
      };
      if (values.eventIds?.length === 0) throw new Error("Choose at least one event");
      const saved = admin
        ? await apiClient.updateAdmin(admin.id, values)
        : await apiClient.createAdmin({ ...values, password: String(form.get("password")) });
      if ("error" in saved) throw new Error(saved.error);
    },
    onSuccess: () => {
      toast({ title: admin ? "Saved" : "The new admin can log in now" });
      onDone();
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(new FormData(event.currentTarget));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{admin ? `Edit ${admin.name}` : "New admin"}</DialogTitle>
        <DialogDescription>
          {admin
            ? "Changes apply at once, also where they are logged in."
            : "Give them the email and password yourself. They can change the password in their profile."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Name">
          <Input name="name" required defaultValue={admin?.name} className="h-11" />
        </Field>
        <Field label="Email">
          <Input
            name="email"
            type="email"
            required
            autoComplete="off"
            defaultValue={admin?.email}
            className="h-11"
          />
        </Field>
        {!admin && (
          <Field label="Password, at least 8 characters">
            <Input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="h-11"
            />
          </Field>
        )}
        <Field label="Role" hint={roles.find(({ value }) => value === role)?.hint}>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className={`${selectStyle} w-full`}
          >
            {roles.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {canLimit && (
          <div className="grid gap-1.5">
            <p className="font-semibold">Can change</p>
            <Segments
              label="Can change"
              value={isLimited ? "some" : "all"}
              onChange={(value) => {
                setIsLimited(value === "some");
                save.reset();
              }}
              options={[
                { value: "all", label: "All events" },
                { value: "some", label: "Only some events" },
              ]}
            />
            {isLimited && (
              <>
                <div className="mt-1 max-h-56 overflow-y-auto rounded-lg border px-3 py-1">
                  {[...events]
                    .sort((a, b) => b.startDate.localeCompare(a.startDate))
                    .map(({ id, name }) => (
                      <label key={id} className="flex min-h-11 items-center gap-2.5">
                        <input
                          type="checkbox"
                          className="accent-primary size-5 shrink-0"
                          checked={eventIds.includes(id)}
                          onChange={(e) => {
                            setEventIds(
                              e.target.checked
                                ? [...eventIds, id]
                                : eventIds.filter((other) => other !== id)
                            );
                            save.reset();
                          }}
                        />
                        {name}
                      </label>
                    ))}
                </div>
                <p className="text-muted-foreground text-sm">
                  They can't add participants, or change departments, admins or the
                  organization.
                </p>
              </>
            )}
          </div>
        )}
        {save.isError && (
          <p role="alert" className="text-destructive font-semibold">
            {save.error.message}
          </p>
        )}
        <Button type="submit" size="lg" disabled={save.isPending}>
          {admin ? "Save" : "Add admin"}
        </Button>
      </form>
    </>
  );
};

const Field = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <label className="grid gap-1.5">
    <span className="font-semibold">{label}</span>
    {children}
    {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
  </label>
);
