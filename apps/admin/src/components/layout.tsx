import { Link, Outlet } from "react-router-dom";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@sports/ui";
import { ProtectedView, useAuth } from "../lib/auth";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserCog,
} from "lucide-react";
import { cn } from "@/lib/utils";
import React, { Suspense } from "react";

const roleConfig = {
  rep: {
    color: "bg-blue-100 text-blue-800",
    icon: Shield,
  },
  manager: {
    color: "bg-green-100 text-green-800",
    icon: ShieldCheck,
  },
  controller: {
    color: "bg-purple-100 text-purple-800",
    icon: UserCog,
  },
  super_admin: {
    color: "bg-red-100 text-red-800",
    icon: ShieldAlert,
  },
} as const;

export default function Layout() {
  const { admin, logout } = useAuth();
  const roleSettings = admin ? roleConfig[admin.role] : roleConfig.rep;
  const RoleIcon = roleSettings.icon;

  return (
    <div className="min-h-screen bg-background font-body">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur-sm supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center">
          <Link to="/" className="mr-6 hidden lg:flex items-center space-x-2">
          <Trophy className="h-6 w-6" />
            <span className="font-bold">Sports Admin</span>
          </Link>
          <NavigationMenuComp />
          <div className="flex ml-auto items-center space-x-4">
            <div
              className={`hidden sm:flex items-center space-x-1.5 px-3 py-1 rounded-full ${roleSettings.color}`}
            >
              <RoleIcon className="h-3.5 w-3.5" />
              <span className="text-xs font-medium capitalize">
                {admin?.role.replace("_", " ")}
              </span>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Avatar>
                  <AvatarImage src={admin?.avatar || ""} alt={admin?.name} />
                  <AvatarFallback>
                    {admin?.name.charAt(0)}
                    {admin?.name.charAt(1)}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {admin?.name}
                    </p>
                    <p className="text-xs leading-none text-muted-foreground">
                      {admin?.email}
                    </p>
                    <div
                      className={`inline-flex w-fit items-center space-x-1.5 px-2 py-0.5 mt-1 rounded-full ${roleSettings.color}`}
                    >
                      <RoleIcon className="h-3 w-3" />
                      <span className="text-xs font-medium capitalize">
                        {admin?.role.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-pointer" asChild>
                  <Link to="/profile">Profile</Link>
                </DropdownMenuItem>
                <ProtectedView requiredRole="controller">
                  <DropdownMenuItem className="cursor-pointer" asChild>
                    <Link to="/admins">Admins</Link>
                  </DropdownMenuItem>
                </ProtectedView>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => logout()}
                >
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="px-1 lg:container py-6">
        <Suspense fallback={<div>Loading...</div>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

const components: { title: string; href: string; description: string }[] = [
  {
    title: "Individual Items",
    href: "/items",
    description: "Manage individual event items and their details.",
  },
  {
    title: "Group Items",
    href: "/group-items",
    description: "Manage group event items and their specifications.",
  },

];

export function NavigationMenuComp() {
  return (
    <NavigationMenu>
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuTrigger>Main</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid gap-3 p-2 md:w-[400px] lg:w-[500px] lg:grid-cols-[.75fr_1fr]">
              <li className="row-span-3 hidden md:list-item">
                <NavigationMenuLink asChild>
                  <Link
                    className="flex h-full w-full select-none flex-col justify-end rounded-md bg-linear-to-b from-muted/50 to-muted p-6 no-underline outline-hidden focus:shadow-md"
                    to="/"
                  >
                    <Trophy className="h-6 w-6" />
                    <div className="mb-2 mt-4 text-lg font-medium">
                      Sports Admin
                    </div>
                    <p className="text-sm leading-tight text-muted-foreground">
                      See points and progress of the current events.
                    </p>
                  </Link>
                </NavigationMenuLink>
              </li>
              <ListItem href="/participants" title="Participants">
                Event participants can be managed here.
              </ListItem>
              <ProtectedView requiredRole="controller">

              <ListItem href="/sections" title="Sections">
                Departments/Sections can be created and managed here.
              </ListItem>
              <ListItem href="/events" title="Events">
                Manage events here.
              </ListItem>
              </ProtectedView>
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuTrigger>Events</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid w-[400px] gap-3 p-4 md:w-[500px] md:grid-cols-2 lg:w-[600px] ">
              {components.map((component) => (
                <ListItem
                  key={component.title}
                  title={component.title}
                  href={component.href}
                >
                  {component.description}
                </ListItem>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <ProtectedView requiredRole="controller">
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
            <Link to="/settings">Settings</Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        </ProtectedView>
      </NavigationMenuList>
    </NavigationMenu>
  );
}

const ListItem = React.forwardRef<
  HTMLAnchorElement,
  React.ComponentPropsWithoutRef<"a">
>(({ className, title, children, href = "#", ...props }, ref) => {
  return (
    <li>
      <NavigationMenuLink asChild>
        <Link
          ref={ref}
          className={cn(
            "block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
            className
          )}
          {...props}
          to={href}
        >
          <div className="text-sm font-medium leading-none">{title}</div>
          <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
            {children}
          </p>
        </Link>
      </NavigationMenuLink>
    </li>
  );
});
ListItem.displayName = "ListItem";
