import React, { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { api, dateStr, METHOD_LABEL, money } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { Avatar, Badge, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Row, Screen } from "../../components/ui";

const STATUS: Record<string, [string, string]> = { unpaid: ["Fee unpaid", C.red], submitted: ["Verify fee", C.amber], paid: ["Active", C.green] };

const confirmDo = (title: string, msg: string): Promise<boolean> =>
  Platform.OS === "web"
    ? Promise.resolve((window as any).confirm(`${title}\n\n${msg}`))
    : new Promise((resolve) => Alert.alert(title, msg, [{ text: "Cancel", style: "cancel", onPress: () => resolve(false) }, { text: "Delete", style: "destructive", onPress: () => resolve(true) }]));

export default function Buildings() {
  const [editId, setEditId] = useState<string | null>(null);
  const [ef, setEf] = useState({ name: "", feeAmount: "" });
  const { data: list, error, reload } = useLoad<any[]>(() => api("/super/buildings"), []);
  const [filter, setFilter] = useState("all");
  const [err, setErr] = useState("");

  const act = async (id: string, action: string, body?: any) => {
    setErr("");
    try {
      await api(`/super/buildings/${id}/${action}`, "POST", body);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const saveEdit = async (b: any) => {
    setErr("");
    try {
      await api(`/super/buildings/${b.buildingId}`, "PATCH", { name: ef.name, feeAmount: ef.feeAmount });
      setEditId(null);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const remove = async (b: any) => {
    if (!(await confirmDo(`Delete ${b.building}?`, "This permanently deletes the building with all its admins, residents, invoices, complaints and parking. It cannot be undone."))) return;
    setErr("");
    try {
      await api(`/super/buildings/${b.buildingId}`, "DELETE");
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const shown = list.filter((b) => filter === "all" || b.status === filter);
  const count = (st: string) => list.filter((b) => b.status === st).length;

  return (
    <Screen title="Buildings" subtitle="Confirm registration fees and activate buildings" onRefresh={reload}>
      <ErrorText text={err || error} />
      <Row style={{ marginBottom: 12 }}>
        {[
          ["all", `All (${list.length})`],
          ["submitted", `To verify (${count("submitted")})`],
          ["unpaid", `Unpaid (${count("unpaid")})`],
          ["paid", `Active (${count("paid")})`],
        ].map(([k, l]) => (
          <Chip key={k} label={l} active={filter === k} onPress={() => setFilter(k)} />
        ))}
      </Row>
      {shown.length === 0 && <Empty text="No buildings here." icon="business-outline" />}
      {shown.map((b) => {
        const [label, color] = STATUS[b.status];
        return (
          <Card key={b.buildingId}>
            <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <Row style={{ flexWrap: "nowrap", flex: 1 }}>
                <Avatar name={b.building} color={color} />
                <View style={{ flex: 1 }}>
                  <H2>{b.building}</H2>
                  <Muted>{b.adminCount} admin(s) · registered {dateStr(b.createdAt).split(",")[0]}</Muted>
                </View>
              </Row>
              <Badge text={label} color={color} />
            </Row>
            <Muted style={{ marginTop: 8 }}>Admin: {b.admins}</Muted>
            <Text style={{ fontSize: 18, fontWeight: "800", marginTop: 6, color: C.text }}>Fee {money(b.amount)}</Text>
            {b.method && <Muted>{METHOD_LABEL[b.method]}{b.reference ? ` · ref ${b.reference}` : ""}</Muted>}
            {b.receiptNo && <Muted>Receipt {b.receiptNo}</Muted>}
            {b.status === "submitted" && (
              <Row style={{ marginTop: 12 }}>
                <Btn small kind="green" icon="checkmark" title="Approve fee" onPress={() => act(b.buildingId, "approve-fee")} />
                <Btn small kind="red" icon="close" title="Reject" onPress={() => act(b.buildingId, "reject-fee")} />
              </Row>
            )}
            {b.status === "unpaid" && (
              <Row style={{ marginTop: 12 }}>
                <Btn small kind="outline" title="Mark paid (cash)" onPress={() => act(b.buildingId, "approve-fee", { method: "cash" })} />
              </Row>
            )}
            {editId === String(b.buildingId) ? (
              <View style={{ marginTop: 12 }}>
                <Input label="Building name" value={ef.name} onChangeText={(v) => setEf({ ...ef, name: v })} />
                <Input label="Registration fee (Rs)" value={ef.feeAmount} onChangeText={(v) => setEf({ ...ef, feeAmount: v })} keyboardType="numeric" />
                <Row>
                  <Btn small kind="green" icon="checkmark" title="Save" onPress={() => saveEdit(b)} />
                  <Btn small kind="outline" title="Cancel" onPress={() => setEditId(null)} />
                </Row>
              </View>
            ) : (
              <Row style={{ marginTop: 12 }}>
                <Btn small kind="ghost" icon="create-outline" title="Edit" onPress={() => { setEditId(String(b.buildingId)); setEf({ name: b.building, feeAmount: String(b.amount) }); }} />
                <Btn small kind="red" icon="trash-outline" title="Delete" onPress={() => remove(b)} />
              </Row>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
