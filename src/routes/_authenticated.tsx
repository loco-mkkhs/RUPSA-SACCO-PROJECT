import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  Link,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db, signOut } from "@/lib/firebase";
import { useSession, useUserProfile, topRole } from "@/lib/session";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Wallet,
  Landmark,
  Users,
  ShieldAlert,
  ScrollText,
  BarChart3,
  LogOut,
  Bot,
  Bell,
  UserCog,
  ShieldCheck,
  PieChart,
  FileText,
  Building2,
  Database,
  Lock,
} from "lucide-react";
import { RupsaChat } from "@/components/rupsa-chat";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    if (!auth.currentUser) {
      // Wait briefly for auth state listener
      await new Promise((r) => setTimeout(r, 200));
      if (!auth.currentUser) {
        throw redirect({ to: "/auth", search: { mode: "signin" } });
      }
    }
  },
  component: AuthedShell,
});

function AuthedShell() {
  const { user, loading: sessionLoading } = useSession();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    if (!sessionLoading && !user) {
      navigate({ to: "/auth", search: { mode: "signin" } });
    }
  }, [sessionLoading, user, navigate]);

  useEffect(() => {
    if (profile) {
      if (profile.status === "banned") {
        toast.error("Your account has been banned by the admin and is under investigation.");
        signOut(auth).then(() => navigate({ to: "/auth" }));
      } else if (profile.status === "deleted") {
        toast.error("This account was permanently deleted.");
        signOut(auth).then(() => navigate({ to: "/auth" }));
      }
    }
  }, [profile, navigate]);

  if (sessionLoading || profileLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground font-medium">
        Loading Rupsa Sacco Portal…
      </div>
    );
  }

  const role = profile?.role || "member";

  const nav = [
    {
      to: "/dashboard",
      label: "Overview",
      icon: LayoutDashboard,
      roles: ["admin", "staff", "member"],
    },
    {
      to: "/transactions",
      label: "Transactions",
      icon: Wallet,
      roles: ["admin", "staff", "member"],
    },
    {
      to: "/shares",
      label: "Shares & Dividends",
      icon: PieChart,
      roles: ["admin", "staff", "member"],
    },
    { to: "/loans", label: "Loans", icon: Landmark, roles: ["admin", "staff", "member"] },
    {
      to: "/reports",
      label: "Account Report",
      icon: FileText,
      roles: ["member", "staff", "admin"],
    },
    {
      to: "/staff",
      label: "Staff Portal",
      icon: Users,
      roles: ["staff", "admin"],
    },
    {
      to: "/admin/users",
      label: "User Management",
      icon: UserCog,
      roles: ["admin"],
    },
    {
      to: "/admin/audit",
      label: "Security & Intrusion Logs",
      icon: ShieldAlert,
      roles: ["admin", "staff"],
    },
    {
      to: "/admin/reports",
      label: "Sacco Financial Reports",
      icon: BarChart3,
      roles: ["admin", "staff"],
    },
    {
      to: "/profile",
      label: "My Profile & Security",
      icon: ShieldCheck,
      roles: ["admin", "staff", "member"],
    },
  ];

  async function handleSignOut() {
    await signOut(auth);
    toast.info("Signed out");
    navigate({ to: "/auth" });
  }

  return (
    <div className="flex min-h-screen w-full bg-secondary/30">
      {/* Sidebar Navigation */}
      <aside className="hidden w-64 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border md:flex">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-sidebar-border">
          <div className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground font-bold text-lg shadow">
            R
          </div>
          <div>
            <div className="font-semibold text-base leading-tight">Rupsa Sacco</div>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-sidebar-primary text-sidebar-primary-foreground">
                {role}
              </span>
              {profile?.membership_number && (
                <span className="text-xs text-sidebar-foreground/70">
                  {profile.membership_number}
                </span>
              )}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3 overflow-y-auto">
          {nav
            .filter((i) => i.roles.includes(role))
            .map((item) => {
              const active =
                pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all ${
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold shadow-sm"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                  }`}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          <Button
            variant="ghost"
            onClick={handleSignOut}
            className="w-full justify-start text-sidebar-foreground/80 hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="size-4 mr-2" /> Sign out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-background shadow-xs sticky top-0 z-10">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
            <div className="flex items-center gap-3">
              <div className="text-xs md:text-sm font-medium text-foreground">
                {profile?.full_name || user?.email}
              </div>
              {profile?.membership_number && (
                <div className="hidden sm:inline-block text-xs bg-muted px-2.5 py-1 rounded-full font-mono text-muted-foreground">
                  Member ID: {profile.membership_number}
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                onClick={() => setChatOpen(true)}
                className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm font-medium"
              >
                <Bot className="mr-2 size-4" /> Ask Rupsa AI
              </Button>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-7xl px-6 py-6 flex-1">
          {profile?.role === "staff" && profile?.status === "pending" && (
            <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 text-sm flex items-center justify-between shadow-xs">
              <div>
                <strong>Staff Approval Pending:</strong> Your Sacco Staff account is currently
                awaiting verification by a Sacco Admin. Staff task permissions (approving loans,
                creating shares, adding assets) will unlock upon admin approval.
              </div>
            </div>
          )}

          <Outlet />
        </div>
      </main>

      <RupsaChat open={chatOpen} onOpenChange={setChatOpen} />
    </div>
  );
}
