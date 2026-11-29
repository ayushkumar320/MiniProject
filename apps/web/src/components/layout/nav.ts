import {
  BarChart3, BellRing, BookOpen, BookOpenCheck, CalendarCheck, ClipboardList, GraduationCap,
  HeartHandshake, LayoutDashboard, Library, ListChecks, Megaphone, MessagesSquare, School, Settings, UserRound, Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth/session-token";

/** `short` is the label in the mobile bottom tab bar, where long words get cut off. */
export type NavItem = { href: string; label: string; icon: LucideIcon; short?: string };

// The first four entries of each list become the mobile bottom tab bar.
export const navByRole: Record<Role, NavItem[]> = {
  ADMIN: [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/students", label: "Students", icon: GraduationCap },
    { href: "/admin/teachers", label: "Teachers", icon: Users },
    { href: "/admin/progress", label: "Progress", icon: HeartHandshake },
    { href: "/admin/classes", label: "Classes", icon: School },
    { href: "/admin/subjects", label: "Subjects", icon: Library },
    { href: "/admin/attendance", label: "Attendance", icon: CalendarCheck },
    { href: "/admin/assessments", label: "Assessments", icon: BookOpenCheck },
    { href: "/admin/assignments", label: "Assignments", icon: ClipboardList },
    { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
    { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    { href: "/admin/settings", label: "Settings", icon: Settings },
  ],
  TEACHER: [
    { href: "/teacher", label: "Dashboard", icon: LayoutDashboard },
    { href: "/teacher/attendance", label: "Attendance", icon: CalendarCheck },
    { href: "/teacher/assessments", label: "Assessments", icon: BookOpenCheck, short: "Marks" },
    { href: "/teacher/messages", label: "Messages", icon: MessagesSquare },
    { href: "/teacher/classes", label: "My Classes", icon: School },
    { href: "/teacher/assignments", label: "Assignments", icon: ClipboardList },
    { href: "/teacher/announcements", label: "Announcements", icon: Megaphone },
    { href: "/teacher/progress", label: "Student Progress", icon: HeartHandshake },
    { href: "/teacher/account", label: "Account", icon: UserRound },
  ],
  STUDENT: [
    { href: "/student", label: "Dashboard", icon: LayoutDashboard },
    { href: "/student/assignments", label: "Assignments", icon: ClipboardList, short: "Tasks" },
    { href: "/student/quizzes", label: "Quizzes", icon: ListChecks },
    { href: "/student/results", label: "Results", icon: BookOpen },
    { href: "/student/attendance", label: "Attendance", icon: CalendarCheck },
    { href: "/student/announcements", label: "Announcements", icon: Megaphone },
    { href: "/student/messages", label: "Messages", icon: MessagesSquare },
    { href: "/student/progress", label: "My Progress", icon: HeartHandshake },
    { href: "/student/profile", label: "Profile", icon: UserRound },
  ],
};

export const brandIcon = BellRing;

export function isActive(pathname: string, href: string) {
  const root = href.split("/").length === 2; // "/admin" etc.
  return root ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
