import React, { createContext, useContext, useEffect, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import { auth, logOut } from "./firebase";
import { usePresence, goOfflineNow } from "@/hooks/use-presence";

interface AuthContextType {
  user:    User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user:    null,
  loading: true,
  signOut: async () => {},
});

function PresenceSync({ uid }: { uid: string | null }) {
  usePresence(uid);
  return null;
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser]       = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signOut = async () => {
    // Mark offline immediately before Firebase tears down the connection.
    // This prevents a ~30 s gap where the user appears online after sign-out.
    if (user?.uid) await goOfflineNow(user.uid);
    await logOut();
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {/* Presence sync is a side-effect-only component so it can use hooks */}
      <PresenceSync uid={user?.uid ?? null} />
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
