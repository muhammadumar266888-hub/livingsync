import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Link } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../lib/auth";
import { api, money } from "../lib/api";
import { AuthShell } from "../components/AuthShell";
import { Banner, Btn, C, Chip, ErrorText, Input, Muted, Row } from "../components/ui";

function RoleCard({ icon, title, text, active, onPress }: { icon: any; title: string; text: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={{ flex: 1, minWidth: 150, borderWidth: 2, borderColor: active ? C.primary : C.border, backgroundColor: active ? C.primarySoft : "#fff", borderRadius: 14, padding: 14 }}
    >
      <Ionicons name={icon} size={22} color={active ? C.primary : C.muted} />
      <Text style={{ fontWeight: "800", color: C.text, marginTop: 6 }}>{title}</Text>
      <Text style={{ color: C.muted, fontSize: 12.5, marginTop: 2 }}>{text}</Text>
    </TouchableOpacity>
  );
}

export default function Register() {
  const { register } = useAuth();
  const [role, setRole] = useState<"admin" | "resident">("resident");
  const [f, setF] = useState({ name: "", email: "", flat: "", password: "", buildingName: "" });
  const [buildings, setBuildings] = useState<{ id: string; name: string }[]>([]);
  const [buildingId, setBuildingId] = useState("");
  const [fee, setFee] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });

  useEffect(() => {
    const loadBuildings = (retry = true) =>
      api("/buildings")
        .then((b) => {
          setBuildings(b);
          setErr("");
        })
        .catch((e) => (retry ? setTimeout(() => loadBuildings(false), 1500) : setErr(e.message)));
    loadBuildings();
    api("/platform").then((p) => setFee(p.feeAmount)).catch(() => {});
  }, []);

  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await register({ ...f, email: f.email.trim(), role, buildingId });
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <AuthShell title="Create your account" subtitle="Choose how you will use LivingSync">
      <Row style={{ marginBottom: 18, flexWrap: "nowrap" }}>
        <RoleCard icon="home-outline" title="Resident" text="Join your building" active={role === "resident"} onPress={() => setRole("resident")} />
        <RoleCard icon="business-outline" title="Building admin" text="Register a new building" active={role === "admin"} onPress={() => setRole("admin")} />
      </Row>

      <Input label="Full name" value={f.name} onChangeText={set("name")} placeholder="Your name" />
      <Input label="Email" value={f.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" placeholder="you@email.com" />

      {role === "admin" ? (
        <>
          <Input label="Building name" value={f.buildingName} onChangeText={set("buildingName")} placeholder="e.g. Sana Dynasty" />
          {fee !== null && (
            <Banner kind="warn">
              <Text style={{ color: C.amber, fontWeight: "800" }}>Registration fee: {money(fee)}</Text>
              <Text style={{ color: C.amber, fontSize: 13, marginTop: 2 }}>
                You pay it after creating your account (Cash, EasyPaisa or JazzCash). Your building goes live as soon as the fee is confirmed.
              </Text>
            </Banner>
          )}
        </>
      ) : (
        <>
          <Text style={{ fontSize: 13, color: C.text, fontWeight: "600", marginBottom: 6 }}>Your building</Text>
          {buildings.length === 0 ? (
            <Muted style={{ marginBottom: 12 }}>No buildings are live yet. Ask your building admin to register first.</Muted>
          ) : (
            <Row style={{ marginBottom: 12 }}>
              {buildings.map((b) => (
                <Chip key={b.id} label={b.name} active={buildingId === b.id} onPress={() => setBuildingId(b.id)} />
              ))}
            </Row>
          )}
          <Input label="Flat / House no." value={f.flat} onChangeText={set("flat")} placeholder="A-101" />
        </>
      )}

      <Input label="Password" value={f.password} onChangeText={set("password")} secureTextEntry placeholder="Choose a password" />
      <ErrorText text={err} />
      <View style={{ marginTop: 6 }}>
        <Btn title={busy ? "Please wait..." : role === "admin" ? "Create building & account" : "Create account"} onPress={go} disabled={busy} full />
      </View>
      <Text style={{ color: C.muted, textAlign: "center", marginTop: 22, fontSize: 14 }}>
        Already have an account?{" "}
        <Link href="/login" style={{ color: C.primary, fontWeight: "700" }}>
          Sign in
        </Link>
      </Text>
    </AuthShell>
  );
}
