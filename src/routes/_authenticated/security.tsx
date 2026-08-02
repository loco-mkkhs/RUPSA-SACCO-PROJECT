import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { doc, updateDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Copy,
  Check,
  Lock,
  Smartphone,
  RefreshCw,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/security")({
  head: () => ({
    meta: [
      { title: "Security — Rupsa Sacco" },
      {
        name: "description",
        content: "Manage two-factor authentication and account security for your Sacco account.",
      },
    ],
  }),
  component: SecurityPage,
});

export function SecurityPage() {
  const currentUser = auth.currentUser;
  const { profile } = useUserProfile(currentUser?.uid);

  const [enrolling, setEnrolling] = useState<{
    secret: string;
    qr: string;
    totp: OTPAuth.TOTP;
  } | null>(null);

  const [code, setCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [showDisableForm, setShowDisableForm] = useState(false);
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[] | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const is2FAEnabled = Boolean(profile?.two_factor_enabled);

  // Start enrolling 2FA
  async function startEnroll() {
    if (!currentUser) return;
    setBusy(true);
    try {
      const secret = new OTPAuth.Secret({ size: 20 });
      const secretBase32 = secret.base32;

      const totp = new OTPAuth.TOTP({
        issuer: "Rupsa Sacco",
        label: profile?.email || currentUser.email || "Sacco User",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret,
      });

      const otpauthUrl = totp.toString();
      const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

      setEnrolling({
        secret: secretBase32,
        qr: qrDataUrl,
        totp,
      });
      setCode("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to initialize 2FA setup");
    } finally {
      setBusy(false);
    }
  }

  // Verify and activate 2FA
  async function handleVerifyAndEnable(e: React.FormEvent) {
    e.preventDefault();
    if (!enrolling || !currentUser) return;

    if (!code || code.trim().length !== 6) {
      toast.error("Please enter the 6-digit verification code from Google Authenticator");
      return;
    }

    setBusy(true);
    try {
      const delta = enrolling.totp.validate({ token: code.trim(), window: 1 });

      if (delta === null) {
        toast.error("Invalid verification code. Please check Google Authenticator and try again.");
        setBusy(false);
        return;
      }

      // Generate 6 backup recovery codes
      const recoveryCodes = Array.from(
        { length: 6 },
        () =>
          `RS2FA-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      );

      const userRef = doc(db, "users", currentUser.uid);
      await updateDoc(userRef, {
        two_factor_enabled: true,
        two_factor_secret: enrolling.secret,
        two_factor_recovery_codes: recoveryCodes,
        two_factor_enabled_at: new Date().toISOString(),
      });

      toast.success("Google Authenticator 2FA Enabled Successfully!");
      setGeneratedRecoveryCodes(recoveryCodes);
      setEnrolling(null);
      setCode("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to enable 2FA");
    } finally {
      setBusy(false);
    }
  }

  // Disable 2FA
  async function handleDisable2FA(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !profile?.two_factor_secret) return;

    if (!disableCode || disableCode.trim().length !== 6) {
      toast.error("Please enter your current 6-digit Google Authenticator code");
      return;
    }

    setBusy(true);
    try {
      const secretObj = OTPAuth.Secret.fromBase32(profile.two_factor_secret);
      const totp = new OTPAuth.TOTP({
        issuer: "Rupsa Sacco",
        label: profile.email,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: secretObj,
      });

      const delta = totp.validate({ token: disableCode.trim(), window: 1 });

      // Check if it matches a recovery code
      const matchedRecovery = profile.two_factor_recovery_codes?.includes(disableCode.trim());

      if (delta === null && !matchedRecovery) {
        toast.error("Invalid 6-digit code or recovery code");
        setBusy(false);
        return;
      }

      const userRef = doc(db, "users", currentUser.uid);
      await updateDoc(userRef, {
        two_factor_enabled: false,
        two_factor_secret: null,
        two_factor_recovery_codes: null,
        two_factor_enabled_at: null,
      });

      toast.success("Two-Factor Authentication Disabled");
      setShowDisableForm(false);
      setDisableCode("");
      setGeneratedRecoveryCodes(null);
    } catch (err) {
      toast.error((err as Error).message || "Failed to disable 2FA");
    } finally {
      setBusy(false);
    }
  }

  function handleCopySecret() {
    if (!enrolling) return;
    navigator.clipboard.writeText(enrolling.secret);
    setCopiedSecret(true);
    toast.success("Secret key copied to clipboard");
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="size-6 text-primary" /> Security & Two-Factor Authentication
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Protect your Sacco account across all devices using Google Authenticator or any standard
          TOTP authenticator app.
        </p>
      </div>

      {/* Account Type Banner */}
      <div className="bg-card border rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Sacco Account Protection
          </div>
          <div className="text-base font-bold capitalize text-foreground mt-0.5">
            Role: <span className="text-primary font-mono">{profile?.role || "Member"}</span> •
            Status:{" "}
            <span className="text-emerald-600 font-semibold uppercase">
              {profile?.status || "Active"}
            </span>
          </div>
        </div>
        <Badge
          variant={is2FAEnabled ? "default" : "destructive"}
          className="text-xs px-3 py-1 font-medium"
        >
          {is2FAEnabled ? "2FA Protection Active" : "2FA Not Enabled"}
        </Badge>
      </div>

      {/* Main 2FA Card */}
      <Card>
        <CardHeader className="border-b pb-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-lg flex items-center gap-2">
                <Smartphone className="size-5 text-primary" /> Google Authenticator (TOTP)
              </CardTitle>
              <CardDescription className="text-xs">
                Generates timed 6-digit codes on your phone for multi-factor login verification.
              </CardDescription>
            </div>
            <Badge variant={is2FAEnabled ? "default" : "outline"} className="capitalize">
              {is2FAEnabled ? "Enabled" : "Disabled"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {/* Recovery Codes Banner */}
          {generatedRecoveryCodes && (
            <div className="border border-emerald-500/30 bg-emerald-500/10 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200 text-sm">
                <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400" />
                Two-Factor Authentication is Now Active!
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                Save these emergency backup recovery codes in a safe place. If you ever lose access
                to your Google Authenticator app, you can use one of these codes to log in.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs bg-background p-3 rounded-xl border">
                {generatedRecoveryCodes.map((rc, idx) => (
                  <div key={idx} className="p-1.5 bg-muted/50 rounded text-center font-bold">
                    {rc}
                  </div>
                ))}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(generatedRecoveryCodes.join("\n"));
                  toast.success("Recovery codes copied to clipboard!");
                }}
                className="text-xs border-emerald-600 text-emerald-700 hover:bg-emerald-50"
              >
                <Copy className="size-3.5 mr-1.5" /> Copy Recovery Codes
              </Button>
            </div>
          )}

          {/* If 2FA is currently enabled */}
          {is2FAEnabled && !enrolling && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl text-emerald-900 dark:text-emerald-200 text-sm">
                <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Google Authenticator is Active</div>
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                    Your Sacco account is protected. Every sign-in attempt will require your 6-digit
                    code from Google Authenticator.
                  </div>
                  {profile?.two_factor_enabled_at && (
                    <div className="text-[11px] text-muted-foreground mt-2">
                      Enabled on: {new Date(profile.two_factor_enabled_at).toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              {!showDisableForm ? (
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setShowDisableForm(true)}
                    className="text-xs"
                  >
                    Disable Two-Factor Authentication
                  </Button>
                </div>
              ) : (
                <form
                  onSubmit={handleDisable2FA}
                  className="border p-4 rounded-xl space-y-4 bg-muted/20"
                >
                  <div className="font-semibold text-sm flex items-center gap-2 text-destructive">
                    <ShieldAlert className="size-4" /> Confirm Disabling 2FA
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Enter the current 6-digit code from Google Authenticator to confirm disabling
                    2FA.
                  </p>
                  <div className="max-w-xs space-y-1.5">
                    <Label htmlFor="disable-code" className="text-xs">
                      6-Digit Authenticator Code
                    </Label>
                    <Input
                      id="disable-code"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      required
                      value={disableCode}
                      onChange={(e) => setDisableCode(e.target.value)}
                      className="font-mono text-center tracking-widest text-lg"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" variant="destructive" size="sm" disabled={busy}>
                      {busy ? "Disabling..." : "Confirm & Disable 2FA"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowDisableForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* If enrolling process is active */}
          {enrolling && (
            <div className="space-y-6 border rounded-2xl p-5 bg-card">
              <div className="space-y-1">
                <div className="font-bold text-base flex items-center gap-2">
                  <KeyRound className="size-5 text-primary" /> Setup Google Authenticator
                </div>
                <p className="text-xs text-muted-foreground">
                  Follow these steps to pair your Google Authenticator app with Rupsa Sacco.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                {/* Step 1: QR Code */}
                <div className="flex flex-col items-center justify-center p-4 border rounded-xl bg-background space-y-3">
                  <div className="text-xs font-semibold text-center text-muted-foreground">
                    Step 1: Scan QR Code with Google Authenticator
                  </div>
                  <img
                    src={enrolling.qr}
                    alt="2FA QR Code"
                    className="size-48 p-2 border rounded-xl bg-white shadow-xs"
                  />
                  <div className="w-full text-center">
                    <div className="text-[11px] text-muted-foreground mb-1">
                      Or manually enter key into app:
                    </div>
                    <div className="flex items-center justify-center gap-2 bg-muted p-2 rounded-lg font-mono text-xs break-all">
                      <span>{enrolling.secret}</span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={handleCopySecret}
                        className="size-6 shrink-0"
                      >
                        {copiedSecret ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Step 2: Verification */}
                <form onSubmit={handleVerifyAndEnable} className="space-y-4">
                  <div className="text-xs font-semibold text-muted-foreground">
                    Step 2: Enter 6-Digit Code from Authenticator App
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="verify-otp" className="text-sm">
                      Security Verification Code
                    </Label>
                    <Input
                      id="verify-otp"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="font-mono text-center tracking-widest text-2xl h-12"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button type="submit" className="flex-1 bg-primary" disabled={busy}>
                      {busy ? "Verifying..." : "Verify & Enable 2FA"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEnrolling(null)}
                      disabled={busy}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* If 2FA is not enabled and not currently enrolling */}
          {!is2FAEnabled && !enrolling && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Enhance your account security by requiring a Google Authenticator verification code
                whenever you log into Rupsa Sacco.
              </p>
              <Button
                onClick={startEnroll}
                disabled={busy}
                className="bg-primary flex items-center gap-2"
              >
                <Lock className="size-4" /> Enable Google Authenticator 2FA
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
