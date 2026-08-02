import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { auth, db, signOut, sendPasswordResetEmail } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { doc, updateDoc, deleteDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { toast } from "sonner";
import { User, Shield, CreditCard, Trash2, ShieldAlert, KeyRound } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My Profile & Security — Rupsa Sacco" },
      {
        name: "description",
        content: "Manage your member profile, payment methods, and account security.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [saving, setSaving] = useState(false);

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        full_name: fullName,
        phone,
        updated_at: new Date().toISOString(),
      });
      toast.success("Profile updated successfully!");
    } catch (err) {
      toast.error((err as Error).message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword() {
    if (!user?.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success("Password reset link sent to your email!");
    } catch (err) {
      toast.error((err as Error).message || "Failed to send reset email");
    }
  }

  // PERMANENT ACCOUNT DELETION WITH WARNING
  async function handlePermanentAccountDeletion() {
    if (!user) return;
    try {
      // Mark deleted in firestore
      await updateDoc(doc(db, "users", user.uid), { status: "deleted" });
      await deleteDoc(doc(db, "users", user.uid));
      await user.delete();

      toast.info("Your Sacco Account has been permanently deleted.");
      await signOut(auth);
      navigate({ to: "/auth" });
    } catch (err) {
      toast.error(
        (err as Error).message || "Account deletion failed. Try re-authenticating first.",
      );
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Account Profile & Security</h1>
        <p className="text-muted-foreground text-sm">
          Manage your personal details, saved payment methods, and account lifecycle.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Membership Profile Overview */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="size-5 text-primary" /> Membership Overview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-muted-foreground">Account Role</span>
              <Badge className="uppercase font-bold">{profile?.role || "Member"}</Badge>
            </div>

            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-muted-foreground">Membership ID</span>
              <span className="font-mono font-bold text-primary">
                {profile?.membership_number || "RS-10001"}
              </span>
            </div>

            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-muted-foreground">Email Address</span>
              <span>{profile?.email || user?.email}</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Account Status</span>
              <Badge variant="default" className="bg-emerald-600 uppercase">
                {profile?.status || "APPROVED"}
              </Badge>
            </div>

            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetPassword}
                className="w-full flex items-center justify-center gap-2"
              >
                <KeyRound className="size-4" /> Send Password Reset Email
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Update Profile Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Edit Personal Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <Label htmlFor="p-name">Full Name</Label>
                <Input
                  id="p-name"
                  required
                  defaultValue={profile?.full_name || ""}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="p-phone">Phone Number</Label>
                <Input
                  id="p-phone"
                  required
                  defaultValue={profile?.phone || ""}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1"
                />
              </div>

              <Button type="submit" className="w-full bg-primary" disabled={saving}>
                {saving ? "Saving Changes..." : "Save Profile Details"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Saved Payment Cards Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CreditCard className="size-5 text-indigo-600" /> Saved Masked Payment Cards
          </CardTitle>
          <CardDescription>
            Securely stored payment methods for quick savings deposits and withdrawals
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!profile?.saved_cards || profile.saved_cards.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">
              No saved payment cards. Cards used during deposits are automatically masked and saved.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {profile.saved_cards.map((card: string, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 border rounded-lg bg-card font-mono text-sm shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <CreditCard className="size-4 text-primary" />
                    <span>{card}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    Saved
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Permanent Account Deletion Section */}
      <Card className="border-destructive/30 bg-destructive/5">
        <CardHeader>
          <CardTitle className="text-lg text-destructive flex items-center gap-2">
            <ShieldAlert className="size-5" /> Danger Zone — Permanent Account Deletion
          </CardTitle>
          <CardDescription className="text-destructive/80">
            Deleting your account will permanently wipe your member profile, savings records, and
            access to Rupsa Sacco.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="flex items-center gap-2">
                <Trash2 className="size-4" /> Permanently Delete My Account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="text-destructive flex items-center gap-2">
                  <ShieldAlert className="size-5" /> Confirm Permanent Account Deletion
                </AlertDialogTitle>
                <AlertDialogDescription>
                  WARNING: Are you absolutely sure? This action is permanent and cannot be undone.
                  All your member account data will be permanently wiped from the Sacco system.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel, Keep My Account</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handlePermanentAccountDeletion}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Yes, Permanently Delete My Account
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
