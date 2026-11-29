"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu, UserRound } from "lucide-react";
import { toast } from "sonner";
import { logout } from "@/actions/auth";
import { markNotificationsRead } from "@/actions/communication";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/lib/auth/session-token";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RealtimeListener } from "./realtime-listener";
import { brandIcon as BrandIcon, isActive, navByRole, type NavItem } from "./nav";

type Notice = { id: string; title: string; body: string; link: string | null; createdAt: string; read: boolean };

const roleLabel: Record<Role, string> = { ADMIN: "Administrator", TEACHER: "Teacher", STUDENT: "Student" };
const accountHref: Record<Role, string> = { ADMIN: "/admin/account", TEACHER: "/teacher/account", STUDENT: "/student/profile" };

export function AppShell({
  role, user, notifications, initialCollapsed, children,
}: {
  role: Role;
  initialCollapsed: boolean;
  user: { name: string; email: string };
  notifications: Notice[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const items = navByRole[role];
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggle = () => {
    const next = !collapsed;
    // Cookie (not localStorage) so the server renders the right width with no flash.
    document.cookie = `stc_sidebar=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
    setCollapsed(next);
  };

  return (
    <div className="flex min-h-dvh">
      <RealtimeListener />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:p-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <div className="flex h-16 items-center gap-2 px-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <BrandIcon className="size-4" aria-hidden="true" />
          </span>
          {!collapsed && <span className="truncate text-sm font-semibold">Student–Teacher Connect</span>}
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2">
          <NavList items={items} pathname={pathname} collapsed={collapsed} />
        </nav>
        <div className="border-t p-3">
          <Button variant="ghost" className="w-full justify-start gap-2" onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronsRight /> : <><ChevronsLeft /> Collapse</>}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="flex h-14 items-center gap-2 px-4 md:h-16 md:px-6">
            <Link href={items[0]!.href} className="flex items-center gap-2 md:hidden">
              <span className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground">
                <BrandIcon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold">STConnect</span>
            </Link>
            <p className="hidden text-sm text-muted-foreground md:block">{roleLabel[role]} workspace</p>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell notifications={notifications} />
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="ghost" className="h-10 gap-2 rounded-full px-1.5 md:pr-3" aria-label="Account menu">
                      <span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                        {initials(user.name)}
                      </span>
                      <span className="hidden max-w-40 truncate text-sm font-medium md:inline">{user.name}</span>
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="font-normal">
                      <span className="block truncate text-sm font-medium text-foreground">{user.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href={accountHref[role]} />}>
                    <UserRound /> Account &amp; password
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => logout()}>
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+1.5rem)] md:px-6 md:pt-8 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid h-[var(--bottom-nav-height)] grid-cols-5 px-[max(0.25rem,env(safe-area-inset-left))]">
          {items.slice(0, 4).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="flex">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.7rem] font-medium text-muted-foreground",
                    active && "text-primary",
                  )}
                >
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-accent")}>
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate px-0.5">{item.short ?? item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger
                render={
                  <button className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium text-muted-foreground">
                    <span className="grid h-7 w-12 place-items-center rounded-full"><Menu className="size-5" aria-hidden="true" /></span>
                    More
                  </button>
                }
              />
              <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]">
                <SheetHeader>
                  <SheetTitle>Menu</SheetTitle>
                </SheetHeader>
                <nav aria-label="All sections" className="overflow-y-auto px-4 pb-2">
                  <NavList items={items} pathname={pathname} collapsed={false} onNavigate={() => setDrawerOpen(false)} />
                </nav>
              </SheetContent>
            </Sheet>
          </li>
        </ul>
      </nav>
    </div>
  );
}

function NavList({ items, pathname, collapsed, onNavigate }: { items: NavItem[]; pathname: string; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                active && "bg-sidebar-accent text-sidebar-accent-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              <item.icon className={cn("size-[1.15rem] shrink-0", active && "text-primary")} aria-hidden="true" />
              {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NotificationBell({ notifications }: { notifications: Notice[] }) {
  const unread = notifications.filter((n) => !n.read).length;
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="relative size-10 rounded-full" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span className="text-sm font-medium text-foreground">Notifications</span>
            {unread > 0 && (
              <button
                className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                disabled={pending}
                onClick={() => start(async () => {
                  const r = await markNotificationsRead();
                  if (!r.ok) toast.error(r.error);
                })}
              >
                Mark all read
              </button>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {notifications.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">You're all caught up.</p>
        ) : (
          notifications.map((n) => (
            <DropdownMenuItem key={n.id} render={n.link ? <Link href={n.link} /> : undefined} className="flex flex-col items-start gap-0.5 py-2">
              <span className="flex w-full items-center gap-2 text-sm font-medium">
                {!n.read && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                {n.title}
              </span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>
              <span className="text-[0.7rem] text-muted-foreground">{n.createdAt}</span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
