import React, { useState } from "react";
import { Text, View } from "react-native";
import { api, dateStr, METHOD_LABEL, money } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { Avatar, Badge, Btn, C, Card, Chip, Empty, ErrorText, H2, Muted, Row, Screen } from "../../components/ui";

const STATUS: Record<string, [string, string]> = { unpaid: ["Fee unpaid", C.red], submitted: ["Verify fee", C.amber], paid: ["Active", C.green] };

export default function Buildings() {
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
                  <Muted>{b.residents} resident(s) · registered {dateStr(b.createdAt).split(",")[0]}</Muted>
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
          </Card>
        );
      })}
    </Screen>
  );
}
