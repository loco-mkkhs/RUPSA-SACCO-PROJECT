import { useEffect, useState } from "react";
import { auth, db } from "./firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";

export type Role = "admin" | "staff" | "member";

export interface UserProfile {
  uid: string;
  email: string;
  full_name: string;
  phone?: string;
  role: Role;
  membership_number?: string;
  status: "pending" | "approved" | "banned" | "deleted";
  savings_balance: number;
  share_capital: number;
  dividends_balance: number;
  banned_reason?: string;
  payment_methods?: Array<{
    id: string;
    type: "card" | "bank";
    masked_card: string; // e.g. "•••• •••• •••• 1234"
    holder_name?: string;
    expiry?: string;
    bank_name?: string;
    created_at: string;
  }>;
  created_at?: string;
}

export function useSession() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return { session: user ? { user } : null, user, loading };
}

export function useUserProfile(uid: string | undefined) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const userDocRef = doc(db, "users", uid);
    const unsub = onSnapshot(
      userDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile({ uid: snapshot.id, ...snapshot.data() } as UserProfile);
        } else {
          setProfile(null);
        }
        setLoading(false);
      },
      (err) => {
        console.error("Error watching user profile:", err);
        setLoading(false);
      },
    );
    return () => unsub();
  }, [uid]);

  return { profile, loading };
}

export function useRoles(uid: string | undefined) {
  const { profile, loading } = useUserProfile(uid);
  const roles: Role[] = profile?.role ? [profile.role] : ["member"];
  return { roles, profile, loading };
}

export function topRole(roles: Role[]): Role {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("staff")) return "staff";
  return "member";
}
