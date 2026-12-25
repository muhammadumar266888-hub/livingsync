import React, { useState } from "react";
import { Text, View } from "react-native";
import { Link } from "expo-router";
import { useAuth } from "../lib/auth";
import { AuthShell } from "../components/AuthShell";
import { Btn, C, ErrorText, Input } from "../components/ui";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (!email.trim() || !password) return setErr("Enter your email and password");
    setBusy(true);
    setErr("");
    try {
      await login(email.trim(), password);
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your account">
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@email.com" />
      <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Your password" onSubmitEditing={go} />
      <Link href="/forgot" style={{ color: C.primary, fontWeight: "700", fontSize: 14, alignSelf: "flex-end", marginBottom: 10 }}>
        Forgot password?
      </Link>
      <ErrorText text={err} />
      <View style={{ marginTop: 6 }}>
        <Btn title={busy ? "Signing in..." : "Sign in"} onPress={go} disabled={busy} full />
      </View>
      <Text style={{ color: C.muted, textAlign: "center", marginTop: 22, fontSize: 14 }}>
        New here?{" "}
        <Link href="/register" style={{ color: C.primary, fontWeight: "700" }}>
          Create an account
        </Link>
      </Text>
    </AuthShell>
  );
}
