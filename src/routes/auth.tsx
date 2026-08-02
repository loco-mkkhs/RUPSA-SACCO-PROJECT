import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  UserCheck,
  Shield,
  ShieldAlert,
  UserPlus,
  LogIn,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import * as OTPAuth from "otpauth";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Authentication — Rupsa Sacco Portal" },
      { name: "description", content: "Access your Rupsa Sacco account securely." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"signin" | "signup">(mode ?? "signin");

  // 2FA Challenge Dialog state
  const [mfaChallenge, setMfaChallenge] = useState<{
    uid: string;
    secret: string;
    recoveryCodes?: string[];
  } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaVerifying, setMfaVerifying] = useState(false);

  useEffect(() => {
    // Keep tab in sync if search param changes
    if (mode && (mode === "signin" || mode === "signup")) {
      setTab(mode);
    }
  }, [mode]);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (user) => {
      if (user && !mfaChallenge) {
        // Check user status in firestore
        const docRef = doc(db, "users", user.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const uData = snap.data();
          if (uData.status === "banned") {
            toast.error(
              "Your account has been banned by the admin and is currently under investigation.",
            );
            await signOut(auth);
            return;
          }
          if (uData.status === "deleted") {
            toast.error("This account was permanently deleted and cannot log in.");
            await signOut(auth);
            return;
          }

          // Check if 2FA is required and enabled
          if (uData.two_factor_enabled && uData.two_factor_secret) {
            setMfaChallenge({
              uid: user.uid,
              secret: uData.two_factor_secret,
              recoveryCodes: uData.two_factor_recovery_codes || [],
            });
            return;
          }
        }
        navigate({ to: "/dashboard" });
      }
    });
    return () => unsub();
  }, [navigate, mfaChallenge]);

  // Handle 2FA submission during login
  async function handleVerify2FALogin(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaChallenge) return;

    if (!mfaCode || mfaCode.trim().length < 6) {
      toast.error("Please enter your 6-digit Google Authenticator code or recovery code.");
      return;
    }

    setMfaVerifying(true);
    try {
      const codeInput = mfaCode.trim();
      let isValid = false;

      // 1. Check TOTP secret
      try {
        const secretObj = OTPAuth.Secret.fromBase32(mfaChallenge.secret);
        const totp = new OTPAuth.TOTP({
          issuer: "Rupsa Sacco",
          algorithm: "SHA1",
          digits: 6,
          period: 30,
          secret: secretObj,
        });

        const delta = totp.validate({ token: codeInput, window: 1 });
        if (delta !== null) {
          isValid = true;
        }
      } catch (err) {
        console.error("TOTP validation error", err);
      }

      // 2. Check Recovery codes
      if (!isValid && mfaChallenge.recoveryCodes?.includes(codeInput)) {
        isValid = true;
        // Remove used recovery code
        const remaining = mfaChallenge.recoveryCodes.filter((rc) => rc !== codeInput);
        await updateDoc(doc(db, "users", mfaChallenge.uid), {
          two_factor_recovery_codes: remaining,
        });
        toast.info("Logged in using backup recovery code.");
      }

      if (!isValid) {
        toast.error("Invalid 6-digit code or recovery code. Please try again.");
        setMfaVerifying(false);
        return;
      }

      toast.success("Two-Factor Authentication Verified!");
      setMfaChallenge(null);
      setMfaCode("");
      navigate({ to: "/dashboard" });
    } catch (err) {
      toast.error((err as Error).message || "Verification failed");
    } finally {
      setMfaVerifying(false);
    }
  }

  async function handleCancel2FA() {
    await signOut(auth);
    setMfaChallenge(null);
    setMfaCode("");
    toast.info("Login canceled");
  }

  return (
    <div className="min-h-screen grid place-items-center bg-secondary/40 p-6">
      <Card className="w-full max-w-md shadow-lg border border-border">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-xl shadow">
            R
          </div>
          <CardTitle className="text-2xl mt-2 font-semibold">Rupsa Sacco Portal</CardTitle>
          <p className="text-xs text-muted-foreground">Savings, Shares, Loans & Financial Growth</p>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as "signin" | "signup")}>
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="signin" className="flex items-center gap-1.5">
                <LogIn className="size-4" /> Sign in
              </TabsTrigger>
              <TabsTrigger value="signup" className="flex items-center gap-1.5">
                <UserPlus className="size-4" /> Open Account
              </TabsTrigger>
            </TabsList>
            <TabsContent value="signin">
              <SignInForm setMfaChallenge={setMfaChallenge} />
            </TabsContent>
            <TabsContent value="signup">
              <SignUpForm />
            </TabsContent>
          </Tabs>

          <div className="mt-6 text-center text-sm">
            <Link to="/" className="text-muted-foreground hover:text-foreground">
              ← Back to home
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 2FA Challenge Modal */}
      <Dialog open={Boolean(mfaChallenge)} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-primary">
              <ShieldCheck className="size-6 text-emerald-600" /> Two-Factor Authentication Required
            </DialogTitle>
            <DialogDescription className="text-xs">
              Your account is protected by Google Authenticator. Open your Google Authenticator app
              and enter the 6-digit passcode.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleVerify2FALogin} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="auth-mfa-code" className="text-xs font-semibold">
                6-Digit Authenticator Passcode
              </Label>
              <Input
                id="auth-mfa-code"
                inputMode="numeric"
                maxLength={20}
                placeholder="123456"
                autoFocus
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                className="font-mono text-center tracking-widest text-2xl h-12"
              />
              <p className="text-[11px] text-muted-foreground text-center">
                Lost your phone? You can also enter one of your 8-character backup recovery codes.
              </p>
            </div>

            <DialogFooter className="flex gap-2 sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={handleCancel2FA}
                disabled={mfaVerifying}
              >
                Cancel Login
              </Button>
              <Button type="submit" className="bg-primary" disabled={mfaVerifying}>
                {mfaVerifying ? "Verifying..." : "Verify & Sign In"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GoogleAuthButton({
  role = "member",
  mode = "signin",
  setMfaChallenge,
}: {
  role?: "member" | "staff" | "admin";
  mode?: "signin" | "signup";
  setMfaChallenge?: (val: { uid: string; secret: string; recoveryCodes?: string[] } | null) => void;
}) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleGoogleAuth() {
    setLoading(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const user = res.user;

      const userRef = doc(db, "users", user.uid);
      const snap = await getDoc(userRef);

      if (!snap.exists()) {
        const memNo = `RS-${Math.floor(10000 + Math.random() * 90000)}`;
        const status = role === "staff" || role === "member" ? "pending" : "approved";

        await setDoc(userRef, {
          email: user.email,
          full_name: user.displayName || "Sacco User",
          role,
          membership_number: memNo,
          status,
          savings_balance: 0,
          share_capital: 0,
          dividends_balance: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        if (role === "staff") {
          toast.info(
            "Staff account created with Google. Awaiting Sacco Admin approval before full access.",
          );
        } else if (role === "member") {
          toast.info(
            "Sacco Member account opened with Google. Your membership is pending approval by Sacco Staff.",
          );
        } else {
          toast.success("Admin account created with Google!");
        }
      } else {
        const uData = snap.data();
        if (uData.status === "banned") {
          toast.error("Your account has been banned by the admin.");
          await signOut(auth);
          setLoading(false);
          return;
        }
        if (uData.status === "deleted") {
          toast.error("This account was permanently deleted.");
          await signOut(auth);
          setLoading(false);
          return;
        }

        if (uData.two_factor_enabled && uData.two_factor_secret && setMfaChallenge) {
          setMfaChallenge({
            uid: user.uid,
            secret: uData.two_factor_secret,
            recoveryCodes: uData.two_factor_recovery_codes || [],
          });
          setLoading(false);
          return;
        }
      }

      toast.success("Signed in with Google successfully!");
      navigate({ to: "/dashboard" });
    } catch (err) {
      console.error(err);
      toast.error((err as Error).message || "Google authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pt-2 space-y-3">
      <div className="relative text-center text-xs text-muted-foreground">
        <span className="relative z-10 bg-card px-2">or continue with Google</span>
        <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full flex items-center justify-center gap-2 font-medium h-10 border-border hover:bg-secondary/50 text-xs sm:text-sm"
        onClick={handleGoogleAuth}
        disabled={loading}
      >
        <svg className="size-4 shrink-0" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
          />
        </svg>
        {loading
          ? "Connecting with Google…"
          : mode === "signup"
            ? `Sign up with Google (${role === "staff" ? "Staff" : role === "admin" ? "Admin" : "Member"})`
            : "Sign in with Google"}
      </Button>
    </div>
  );
}

function SignInForm({
  setMfaChallenge,
}: {
  setMfaChallenge: (val: { uid: string; secret: string; recoveryCodes?: string[] } | null) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"member" | "staff" | "admin">("member");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter email and password");
      return;
    }

    setLoading(true);
    try {
      const res = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = res.user;

      const userRef = doc(db, "users", user.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const uData = snap.data();
        if (uData.status === "banned") {
          toast.error(
            "Your account has been banned by the admin and is currently under investigation.",
          );
          await signOut(auth);
          setLoading(false);
          return;
        }
        if (uData.status === "deleted") {
          toast.error("This account was permanently deleted and cannot log in.");
          await signOut(auth);
          setLoading(false);
          return;
        }

        // Handle 2FA check
        if (uData.two_factor_enabled && uData.two_factor_secret) {
          setMfaChallenge({
            uid: user.uid,
            secret: uData.two_factor_secret,
            recoveryCodes: uData.two_factor_recovery_codes || [],
          });
          setLoading(false);
          return;
        }

        if (uData.role === "staff" && uData.status === "pending") {
          toast.info(
            "Your Staff account is awaiting Sacco Admin approval. You have limited read-only access.",
          );
        }
        if (uData.role === "member" && uData.status === "pending") {
          toast.info("Your Sacco Member account is currently pending approval by Sacco Staff.");
        }
      } else {
        // Create user document if missing
        const memNo = `RS-${Math.floor(10000 + Math.random() * 90000)}`;
        await setDoc(userRef, {
          email: user.email,
          full_name: user.displayName || user.email?.split("@")[0] || "Sacco User",
          role: selectedRole,
          membership_number: memNo,
          status: "approved",
          savings_balance: 0,
          share_capital: 0,
          dividends_balance: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      toast.success("Signed in successfully");
      navigate({ to: "/dashboard" });
    } catch (err: unknown) {
      console.error(err);
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/operation-not-allowed") {
        toast.error(
          "Email & Password sign-in is disabled in your Firebase Auth settings. Please click 'Sign in with Google' below!",
          { duration: 8000 },
        );
      } else if (
        code === "auth/invalid-credential" ||
        code === "auth/user-not-found" ||
        code === "auth/wrong-password"
      ) {
        toast.error("Invalid email or password. You can also sign in with Google below.");
      } else if (code === "auth/invalid-email") {
        toast.error("Please enter a valid email address.");
      } else if (code === "auth/user-disabled") {
        toast.error("This user account has been disabled. Please contact Sacco Administration.");
      } else {
        toast.error(
          (err as Error).message || "Sign in failed. Please try signing in with Google below.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!email) {
      toast.error("Enter your email address in the field above first");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      toast.success("Password reset email sent. Check your inbox!");
    } catch (err) {
      toast.error((err as Error).message || "Failed to send reset email");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 pt-2">
      <div>
        <Label htmlFor="si-role">Account Role</Label>
        <Select
          value={selectedRole}
          onValueChange={(v) => setSelectedRole(v as "member" | "staff" | "admin")}
        >
          <SelectTrigger id="si-role" className="w-full mt-1">
            <SelectValue placeholder="Select account type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="member">Sacco Member</SelectItem>
            <SelectItem value="staff">Sacco Staff</SelectItem>
            <SelectItem value="admin">Sacco Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="si-email">Email Address</Label>
        <Input
          id="si-email"
          type="email"
          required
          placeholder="e.g. member@rupsasacco.co.ke"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <Label htmlFor="si-pw">Password</Label>
          <button
            type="button"
            onClick={handleResetPassword}
            className="text-xs text-primary hover:underline"
          >
            Forgot?
          </button>
        </div>
        <div className="relative">
          <Input
            id="si-pw"
            type={showPassword ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <Button type="submit" className="w-full bg-primary font-medium h-10" disabled={loading}>
        {loading
          ? "Signing in..."
          : `Sign in as ${selectedRole === "admin" ? "Admin" : selectedRole === "staff" ? "Staff" : "Member"}`}
      </Button>

      <GoogleAuthButton role={selectedRole} mode="signin" setMfaChallenge={setMfaChallenge} />
    </form>
  );
}

function SignUpForm() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"member" | "staff" | "admin">("member");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName || !email || !password) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setLoading(true);
    try {
      const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = res.user;

      const memNo = `RS-${Math.floor(10000 + Math.random() * 90000)}`;
      const status = role === "staff" || role === "member" ? "pending" : "approved";

      const userRef = doc(db, "users", user.uid);
      await setDoc(userRef, {
        email: email.trim(),
        full_name: fullName.trim(),
        phone: phone.trim(),
        role,
        membership_number: memNo,
        status,
        savings_balance: 0,
        share_capital: 0,
        dividends_balance: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (role === "staff") {
        toast.info(
          "Staff Account Created: Your account is pending approval by the Sacco Admin before unlocking full staff features.",
        );
      } else if (role === "admin") {
        toast.success("Admin Account Created successfully");
      } else {
        toast.info(
          "Sacco Member Account Opened: Your membership is pending approval by Sacco Staff.",
        );
      }

      navigate({ to: "/dashboard" });
    } catch (err: unknown) {
      console.error(err);
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/operation-not-allowed") {
        toast.error(
          "Email & Password registration is disabled in your Firebase Auth settings. Please click 'Sign up with Google' below!",
          { duration: 8000 },
        );
      } else if (code === "auth/email-already-in-use") {
        toast.error(
          "An account with this email already exists. Please switch to Sign In or use Google.",
        );
      } else if (code === "auth/invalid-email") {
        toast.error("Please enter a valid email address.");
      } else if (code === "auth/weak-password") {
        toast.error("Password must be at least 6 characters long.");
      } else {
        toast.error(
          (err as Error).message || "Failed to create account. Please try signing up with Google.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 pt-2">
      <div>
        <Label htmlFor="su-role">Account Type</Label>
        <Select value={role} onValueChange={(v) => setRole(v as "member" | "staff" | "admin")}>
          <SelectTrigger id="su-role" className="w-full mt-1">
            <SelectValue placeholder="Select account type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="member">Sacco Member (Requires Staff Approval)</SelectItem>
            <SelectItem value="staff">Sacco Staff (Requires Admin Approval)</SelectItem>
            <SelectItem value="admin">Sacco Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="su-name">Full Name</Label>
        <Input
          id="su-name"
          required
          placeholder="e.g. John Doe"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      </div>

      <div>
        <Label htmlFor="su-phone">Phone Number</Label>
        <Input
          id="su-phone"
          required
          placeholder="+254 700 000000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>

      <div>
        <Label htmlFor="su-email">Email Address</Label>
        <Input
          id="su-email"
          type="email"
          required
          placeholder="e.g. user@rupsasacco.co.ke"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div>
        <Label htmlFor="su-pw">Password</Label>
        <div className="relative">
          <Input
            id="su-pw"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <Button
        type="submit"
        className="w-full bg-accent text-accent-foreground font-medium hover:bg-accent/90 h-10"
        disabled={loading}
      >
        {loading
          ? "Creating account..."
          : `Register ${role === "staff" ? "Sacco Staff" : role === "admin" ? "Sacco Admin" : "Sacco Member"}`}
      </Button>

      <GoogleAuthButton role={role} mode="signup" />
    </form>
  );
}
