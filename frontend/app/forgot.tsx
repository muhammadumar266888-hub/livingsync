import React, { useState } from "react";
import { Text, View } from "react-native";
import { Link } from "expo-router";
import { api } from "../lib/api";
import { AuthShell } from "../components/AuthShell";
import { Btn, C, ErrorText, Input, Muted, Success } from "../components/ui";

// Sends a request: residents are helped by their building admin, building admins by the super admin
export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!email.trim()) return setErr("Enter your email");
    setBusy(true);
    setErr("");
    try {
      await api("/auth/forgot", "POST", { email: email.trim() });
      setSent(true);
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <AuthShell title="Forgot password" subtitle="Ask for a new password">
      {sent ? (
        <>
          <Success text="Request sent" />
          <Muted style={{ marginTop: 6 }}>Residents: your building admin will give you a new password.</Muted>
          <Muted style={{ marginTop: 4 }}>Building admins: the LivingSync team will give you a new password.</Muted>
          <Muted style={{ marginTop: 4 }}>After signing in, you can change it in the Account tab.</Muted>
        </>
      ) : (
        <>
          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@email.com" onSubmitEditing={send} />
          <ErrorText text={err} />
          <View style={{ marginTop: 6 }}>
            <Btn title={busy ? "Please wait..." : "Send request"} onPress={send} disabled={busy} full />
          </View>
        </>
      )}
      <Text style={{ color: C.muted, textAlign: "center", marginTop: 22, fontSize: 14 }}>
        Remember it?{" "}
        <Link href="/login" style={{ color: C.primary, fontWeight: "700" }}>
          Sign in
        </Link>
      </Text>
    </AuthShell>
  );
}
