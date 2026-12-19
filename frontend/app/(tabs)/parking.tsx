import React, { useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../lib/auth";
import { api } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { Badge, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Row, Screen, SectionTitle } from "../../components/ui";

export default function Parking() {
  const { user } = useAuth();
  return user?.role === "admin" ? <AdminParking /> : <ResidentParking />;
}

function ResidentParking() {
  const { data: mine, error, reload } = useLoad<any[]>(() => api("/parking/mine"), []);
  return (
    <Screen title="My parking" subtitle="Your assigned slot" onRefresh={reload}>
      <ErrorText text={error} />
      {mine.length === 0 ? (
        <Empty text="No parking slot assigned yet. Please contact your building admin." icon="car-outline" />
      ) : (
        mine.map((p) => (
          <Card key={p.id} style={{ alignItems: "center", paddingVertical: 36, backgroundColor: C.primarySoft, borderColor: "#c7d2fe" }}>
            <Muted>Your parking slot</Muted>
            <Text style={{ fontSize: 56, fontWeight: "900", color: C.primary, letterSpacing: -1 }}>{p.label}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

function AdminParking() {
  const { data: slots, error, reload } = useLoad<any[]>(() => api("/parking"), []);
  const { data: users } = useLoad<any[]>(() => api("/users"), []);
  const [label, setLabel] = useState("");
  const [err, setErr] = useState("");

  const assign = async (id: string, userId: string | null) => {
    setErr("");
    try {
      await api(`/parking/${id}`, "PATCH", { userId });
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const add = async () => {
    setErr("");
    try {
      await api("/parking", "POST", { label });
      setLabel("");
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <Screen title="Parking" subtitle="Create slots and assign them to residents" onRefresh={reload}>
      <Card>
        <H2>Add a slot</H2>
        <Input value={label} onChangeText={setLabel} placeholder="e.g. P-7" onSubmitEditing={add} />
        <Btn title="Add parking slot" icon="add-circle" onPress={add} />
      </Card>
      <ErrorText text={err || error} />
      <SectionTitle>Slots ({slots.length})</SectionTitle>
      {slots.length === 0 && <Empty text="No slots yet." icon="car-outline" />}
      {slots.map((p) => (
        <Card key={p.id}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: C.text }}>{p.label}</Text>
            <Badge text={p.user ? `${p.user.name} · ${p.user.flat}` : "Free"} color={p.user ? C.primary : C.green} />
          </Row>
          <Muted style={{ marginVertical: 8 }}>Assign to</Muted>
          <Row>
            <Chip label="Free" active={!p.userId} onPress={() => assign(p.id, null)} />
            {users.map((u) => (
              <Chip key={u.id} label={`${u.name} · ${u.flat}`} active={p.userId === u.id} onPress={() => assign(p.id, u.id)} />
            ))}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
