"use client";

import { HeartPulse, Hospital, LayoutDashboard, PanelsTopLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { Membership } from "@/features/auth/types";
import { availablePanels } from "@/features/hospitals/panels";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const mainNav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/hospitals", label: "Hospitals", icon: Hospital },
];

export function HospitalNavigation({ memberships }: { memberships: Membership[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  const hospitalId = pathname.split("/")[2];
  const current = hospitalId
    ? memberships.find(({ hospital }) => String(hospital.id) === hospitalId)
    : memberships[0];
  const base = `/hospitals/${current?.hospital.id}`;
  const navigation = current
    ? [
        { href: base, label: "Hospital overview", icon: PanelsTopLeft },
        ...availablePanels(current).map(({ path, label, icon }) => ({
          href: `${base}/${path}`,
          label,
          icon,
        })),
      ]
    : [];

  function menu(items: typeof mainNav) {
    return (
      <SidebarMenu>
        {items.map(({ href, label, icon: Icon }) => (
          <SidebarMenuItem key={href}>
            <SidebarMenuButton
              isActive={
                pathname === href || (href.startsWith(base + "/") && pathname.startsWith(href + "/"))
              }
              tooltip={label}
              render={<Link href={href} onClick={() => setOpenMobile(false)} />}
            >
              <Icon />
              <span>{label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    );
  }

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Overview</SidebarGroupLabel>
        <SidebarGroupContent>{menu(mainNav)}</SidebarGroupContent>
      </SidebarGroup>
      {current && (
        <SidebarGroup className="border-t border-sidebar-border pt-4">
          <SidebarGroupLabel>Current hospital</SidebarGroupLabel>
          <NativeSelect
            aria-label="Current hospital"
            title={current.hospital.name}
            className="mb-3 w-full group-data-[collapsible=icon]:hidden [&_select]:border-sidebar-border [&_select]:text-ellipsis [&_svg]:text-sidebar-foreground [&_option]:text-foreground [&_option]:bg-background"
            value={current.hospital.id}
            onChange={(event) => {
              router.push(`/hospitals/${event.target.value}`);
              setOpenMobile(false);
            }}
          >
            {memberships.map(({ hospital }) => (
              <option key={hospital.id} value={hospital.id}>
                {hospital.name} · {hospital.code}
              </option>
            ))}
          </NativeSelect>
          <SidebarGroupContent>{menu(navigation)}</SidebarGroupContent>
        </SidebarGroup>
      )}
    </>
  );
}

// The sidebar and its provider hydrate together, even when the session is still loading.
export function AppSidebar({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" onClick={() => setOpenMobile(false)} />}>
              <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <HeartPulse className="size-5" />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">Hospital</span>
                <span className="truncate text-xs text-sidebar-foreground/70">Management</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>{children}</SidebarContent>
      <SidebarFooter>{footer}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
