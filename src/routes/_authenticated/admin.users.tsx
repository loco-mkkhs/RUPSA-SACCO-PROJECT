import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { UserProfile } from "@/types";
import { collection, getDocs, doc, updateDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { UserCheck, Ban, Trash2, Database, ShieldAlert, CheckCircle2, UserCog } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [
      { title: "User & Security Management — Rupsa Sacco Admin" },
      {
        name: "description",
        content: "Manage users, staff approvals, ban/unban, and database backups.",
      },
    ],
  }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const currentUser = auth.currentUser;
  const { profile: adminProfile } = useUserProfile(currentUser?.uid);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    const unsub = onSnapshot(collection(db, "users"), (snap) => {
      setUsers(snap.docs.map((d) => ({ id: d.id, uid: d.id, ...d.data() }) as UserProfile));
    });
    return () => unsub();
  }, [currentUser]);

  // Change Role
  async function handleRoleChange(userId: string, newRole: "member" | "staff" | "admin") {
    if (!userId) {
      toast.error("Invalid user ID");
      return;
    }
    try {
      await updateDoc(doc(db, "users", userId), { role: newRole });
      toast.success(`Role updated to ${newRole}`);
    } catch (err) {
      toast.error((err as Error).message || "Failed to update role");
    }
  }

  // Approve Pending User (Staff or Member)
  async function handleApproveUser(userId: string, role?: string) {
    if (!userId) {
      toast.error("Invalid user ID");
      return;
    }
    try {
      await updateDoc(doc(db, "users", userId), { status: "approved" });
      toast.success(`${role === "staff" ? "Staff" : "Member"} account approved successfully!`);
    } catch (err) {
      toast.error((err as Error).message || "Approval failed");
    }
  }

  // Ban or Unban User
  async function handleToggleBan(userId: string, currentStatus: string) {
    if (!userId) {
      toast.error("Invalid user ID");
      return;
    }

    if (currentUser?.uid && userId === currentUser.uid) {
      toast.error("Security Enforcement: An administrator cannot ban their own account!");
      return;
    }

    try {
      const newStatus = currentStatus === "banned" ? "approved" : "banned";
      await updateDoc(doc(db, "users", userId), { status: newStatus });
      toast.success(
        newStatus === "banned"
          ? "User account has been banned. They will be notified upon login."
          : "User account unbanned successfully.",
      );
    } catch (err) {
      toast.error((err as Error).message || "Failed to update ban status");
    }
  }

  // Permanent Account Deletion by Admin
  async function handleDeleteUser(userId: string, userName: string) {
    if (!userId) {
      toast.error("Invalid user ID");
      return;
    }

    if (currentUser?.uid && userId === currentUser.uid) {
      toast.error("Security Enforcement: An administrator cannot delete their own account!");
      return;
    }

    try {
      await updateDoc(doc(db, "users", userId), { status: "deleted" });
      await deleteDoc(doc(db, "users", userId));
      toast.info(`Permanently deleted account for ${userName}.`);
    } catch (err) {
      toast.error((err as Error).message || "Failed to delete user");
    }
  }

  // Export Full Database JSON Backup
  async function handleDownloadDatabaseBackup() {
    setDownloadingBackup(true);
    try {
      const collectionsToBackup = [
        "users",
        "transactions",
        "loans",
        "shares_offerings",
        "shares_purchases",
        "sacco_assets",
        "audit_logs",
      ];

      const backupData: Record<string, Record<string, unknown>[]> = {};

      for (const colName of collectionsToBackup) {
        const snap = await getDocs(collection(db, colName));
        backupData[colName] = snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
      }

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Rupsa_Sacco_Database_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();

      toast.success("Full Sacco Database JSON Snapshot downloaded successfully!");
    } catch (err) {
      toast.error((err as Error).message || "Database backup failed");
    } finally {
      setDownloadingBackup(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin User & Security Management</h1>
          <p className="text-muted-foreground text-sm">
            Approve staff, manage member permissions, ban/unban accounts, and export database
            backups.
          </p>
        </div>

        <Button
          onClick={handleDownloadDatabaseBackup}
          className="bg-primary flex items-center gap-2"
          disabled={downloadingBackup}
        >
          <Database className="size-4" />
          {downloadingBackup ? "Exporting Backup..." : "Export Full System Backup (JSON)"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>User Roster & Access Controls</CardTitle>
          <CardDescription>Manage Sacco Members, Staff, and Administrators</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User / Member Name</TableHead>
                <TableHead>Member #</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => {
                const targetId = u.uid || (u as unknown as { id: string }).id;
                const isSelf = currentUser?.uid && targetId === currentUser.uid;

                return (
                  <TableRow key={targetId}>
                    <TableCell className="font-semibold">
                      <div className="flex items-center gap-2">
                        <span>{u.full_name || u.email}</span>
                        {isSelf && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-primary/10 text-primary border-primary/30"
                          >
                            You
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {u.membership_number || "-"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                    <TableCell>
                      <Select
                        value={u.role || "member"}
                        onValueChange={(r) =>
                          handleRoleChange(targetId, r as "member" | "staff" | "admin")
                        }
                      >
                        <SelectTrigger className="w-28 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="staff">Staff</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          u.status === "banned"
                            ? "destructive"
                            : u.status === "pending"
                              ? "secondary"
                              : "default"
                        }
                        className="capitalize text-[10px]"
                      >
                        {u.status || "approved"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      {/* Approve pending user button */}
                      {u.status === "pending" && (
                        <Button
                          size="sm"
                          onClick={() => handleApproveUser(targetId, u.role)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs"
                        >
                          <CheckCircle2 className="size-3 mr-1" /> Approve{" "}
                          {u.role === "staff" ? "Staff" : "Member"}
                        </Button>
                      )}

                      {/* Ban / Unban Toggle */}
                      <Button
                        size="sm"
                        variant={u.status === "banned" ? "outline" : "secondary"}
                        onClick={() => handleToggleBan(targetId, u.status)}
                        disabled={Boolean(isSelf)}
                        title={isSelf ? "You cannot ban your own administrator account" : ""}
                        className="h-8 text-xs"
                      >
                        <Ban className="size-3 mr-1 text-destructive" />
                        {isSelf
                          ? "Self Account"
                          : u.status === "banned"
                            ? "Unban User"
                            : "Ban User"}
                      </Button>

                      {/* Delete Account */}
                      {!isSelf ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive h-8 text-xs"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-destructive flex items-center gap-2">
                                <ShieldAlert className="size-5" /> Delete User Account
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to permanently delete the account for{" "}
                                <strong>{u.full_name || u.email}</strong>? This action cannot be
                                reversed.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteUser(targetId, u.full_name || u.email)}
                                className="bg-destructive text-destructive-foreground"
                              >
                                Delete User
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
