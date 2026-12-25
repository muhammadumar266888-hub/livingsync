import React, { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { useAuth } from "../../lib/auth";
import { api } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { Avatar, Badge, Banner, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Row, Screen, SectionTitle, Success } from "../../components/ui";

const confirmDo = (title: string, msg: string): Promise<boolean> =>
  Platform.OS === "web"
    ? Promise.resolve((window as any).confirm(`${title}\n\n${msg}`))
    : new Promise((resolve) => Alert.alert(title, msg, [{ text: "Cancel", style: "cancel", onPress: () => resolve(false) }, { text: "Delete", style: "destructive", onPress: () => resolve(true) }]));

export default function Members() {
  const { user: me } = useAuth();
  const [editId, setEditId] = useState<string | null>(null);
  const [ef, setEf] = useState({ name: "", email: "", flat: "", password: "" });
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

  const startEdit = (u: any) => {
    setEditId(String(u.id));
    setEf({ name: u.name, email: u.email, flat: u.role === "resident" ? u.flat || "" : "", password: "" });
    setErr("");
    setMsg("");
  };
  const saveEdit = async (u: any) => {
    setErr("");
    try {
      await api(`/users/${u.id}`, "PATCH", { ...ef, email: ef.email.trim() });
      setEditId(null);
      setMsg(`${ef.name} was updated.`);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const ignoreReset = async (u: any) => {
    setErr("");
    try {
      await api(`/users/${u.id}`, "PATCH", { ignoreReset: true });
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const remove = async (u: any) => {
    if (!(await confirmDo(`Delete ${u.name}?`, "This removes the account and all of their invoices and complaints. It cannot be undone."))) return;
    setErr("");
    try {
      await api(`/users/${u.id}`, "DELETE");
      setMsg(`${u.name} was deleted.`);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <Screen title="Members" subtitle="Add, edit or delete the admins and residents of your building" onRefresh={reload}>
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
          {u.resetRequested && <Banner kind="warn" text="Forgot password. Tap Edit, set a new password and share it with them." />}
          {editId === String(u.id) ? (
            <View style={{ marginTop: 12 }}>
              <Input label="Full name" value={ef.name} onChangeText={(v) => setEf({ ...ef, name: v })} />
              <Input label="Email" value={ef.email} onChangeText={(v) => setEf({ ...ef, email: v })} autoCapitalize="none" keyboardType="email-address" />
              {u.role === "resident" && <Input label="Flat / House no." value={ef.flat} onChangeText={(v) => setEf({ ...ef, flat: v })} />}
              <Input label="New password (leave empty to keep the old one)" value={ef.password} onChangeText={(v) => setEf({ ...ef, password: v })} />
              <Row>
                <Btn small kind="green" icon="checkmark" title="Save" onPress={() => saveEdit(u)} />
                <Btn small kind="outline" title="Cancel" onPress={() => setEditId(null)} />
              </Row>
            </View>
          ) : (
            <Row style={{ marginTop: 10 }}>
              <Btn small kind="ghost" icon="create-outline" title="Edit" onPress={() => startEdit(u)} />
              {String(u.id) !== String(me?.id) && <Btn small kind="red" icon="trash-outline" title="Delete" onPress={() => remove(u)} />}
              {u.resetRequested && <Btn small kind="outline" title="Ignore request" onPress={() => ignoreReset(u)} />}
            </Row>
          )}
        </Card>
      ))}
    </Screen>
  );
}
