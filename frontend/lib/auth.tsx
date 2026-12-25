import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, TOKEN_KEY } from "./api";

export type User = {
  id: string;
  name: string;
  email: string;
  flat: string;
  role: "superadmin" | "admin" | "resident";
  buildingId: string | null;
  building: string | null;
  feeStatus: string | null;
};
type Ctx = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (b: any) => Promise<void>;
  changePassword: (current: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        if (await AsyncStorage.getItem(TOKEN_KEY)) setUser(await api("/me"));
      } catch {
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
      setLoading(false);
    })();
  }, []);

  const finish = async (r: { token: string; user: User }) => {
    await AsyncStorage.setItem(TOKEN_KEY, r.token);
    setUser(r.user);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login: async (email, password) => finish(await api("/auth/login", "POST", { email, password })),
        register: async (b) => finish(await api("/auth/register", "POST", b)),
        // old sessions end, this device gets a new token
        changePassword: async (current, password) => finish(await api("/auth/password", "POST", { current, password })),
        logout: async () => {
          await AsyncStorage.removeItem(TOKEN_KEY);
          setUser(null);
        },
        // re-read my profile (e.g. after the super admin approves the building fee)
        refresh: async () => {
          try {
            setUser(await api("/me"));
          } catch {}
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
