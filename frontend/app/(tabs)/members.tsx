import React, { useState } from "react";
import { View } from "react-native";
import { api } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { Avatar, Badge, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Row, Screen, SectionTitle, Success } from "../../components/ui";

export default function Members() {
  const { data: list, error, reload } = useLoad<any[]>(() => api("/members"), []);
  const [role, setRole] = useState<"resident" | "admin">("resident");
  const [f, setF] = useState({ name: "", email: "", flat: "", password: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });

  const add = async () => {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const u = await api("/users", "POST", { ...f, email: f.email.trim(), role });
      setMsg(`${u.name} was added as ${u.role === "admin" ? "an admin" : "a resident"}. Share the email and password with them so they can sign in.`);
      setF({ name: "", email: "", flat: "", password: "" });
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <Screen title="Members" subtitle="Add admins and residents to your building" onRefresh={reload}>
      <Card>
        <H2>Add a member</H2>
        <Row style={{ marginBottom: 14 }}>
          <Chip label="Resident" active={role === "resident"} onPress={() => setRole("resident")} />
          <Chip label="Admin" active={role === "admin"} onPress={() => setRole("admin")} />
        </Row>
        <Input label="Full name" value={f.name} onChangeText={set("name")} />
        <Input label="Email" value={f.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" />
        {role === "resident" && <Input label="Flat / House no." value={f.flat} onChangeText={set("flat")} placeholder="A-101" />}
        <Input label="Password (share it with them)" value={f.password} onChangeText={set("password")} />
        <Success text={msg} />
        <ErrorText text={err} />
        <Btn title={busy ? "Adding..." : role === "admin" ? "Create admin" : "Create resident"} icon="person-add" onPress={add} disabled={busy} />
      </Card>

      <SectionTitle>People in this building ({list.length})</SectionTitle>
      <ErrorText text={error} />
      {list.length === 0 && <Empty text="No members yet." icon="people-outline" />}
      {list.map((u) => (
        <Card key={u.id} style={{ paddingVertical: 12 }}>
          <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <Row style={{ flexWrap: "nowrap", flex: 1 }}>
              <Avatar name={u.name} color={u.role === "admin" ? C.primary : C.green} />
              <View style={{ flex: 1 }}>
                <H2>{u.name}</H2>
                <Muted>{u.email}{u.role === "resident" ? ` · Flat ${u.flat}` : ""}</Muted>
              </View>
            </Row>
            <Badge text={u.role === "admin" ? "Admin" : "Resident"} color={u.role === "admin" ? C.primary : C.green} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
