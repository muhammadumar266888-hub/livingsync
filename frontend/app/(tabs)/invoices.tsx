import React, { useState } from "react";
import { Text } from "react-native";
import { api, METHOD_LABEL, money } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { PdfButton } from "../../components/PdfButton";
import { Avatar, Badge, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Row, Screen, SectionTitle, Success } from "../../components/ui";
import { View } from "react-native";

const STATUS: Record<string, [string, string]> = { unpaid: ["Unpaid", C.red], submitted: ["Verify payment", C.amber], paid: ["Paid", C.green] };

export default function Invoices() {
  const { data: list, error, reload } = useLoad<any[]>(() => api("/invoices"), []);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [amount, setAmount] = useState("5000");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("all");

  const generate = async () => {
    setErr("");
    setMsg("");
    try {
      const r = await api("/invoices/generate", "POST", { month, amount: Number(amount) });
      setMsg(r.created ? `${r.created} invoice(s) created` : "Nothing new: every resident already has an invoice for this month");
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  const act = async (id: string, action: string, body?: any) => {
    setErr("");
    try {
      await api(`/invoices/${id}/${action}`, "POST", body);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const shown = list.filter((i) => filter === "all" || i.status === filter);
  const count = (st: string) => list.filter((i) => i.status === st).length;

  return (
    <Screen title="Invoices" subtitle="Monthly maintenance for all residents" onRefresh={reload}>
      <Card>
        <H2>Generate monthly invoices</H2>
        <Muted style={{ marginBottom: 12 }}>Creates one invoice for every resident who does not have one for that month.</Muted>
        <Row style={{ alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Input label="Month (YYYY-MM)" value={month} onChangeText={setMonth} />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Input label="Amount (Rs)" value={amount} onChangeText={setAmount} keyboardType="numeric" />
          </View>
        </Row>
        <Success text={msg} />
        <ErrorText text={err || error} />
        <Btn title="Generate for all residents" icon="add-circle" onPress={generate} />
      </Card>

      <SectionTitle>All invoices</SectionTitle>
      <Row style={{ marginBottom: 12 }}>
        {[
          ["all", `All (${list.length})`],
          ["submitted", `To verify (${count("submitted")})`],
          ["unpaid", `Unpaid (${count("unpaid")})`],
          ["paid", `Paid (${count("paid")})`],
        ].map(([k, l]) => (
          <Chip key={k} label={l} active={filter === k} onPress={() => setFilter(k)} />
        ))}
      </Row>

      {shown.length === 0 && <Empty text="No invoices here." icon="receipt-outline" />}
      {shown.map((inv) => {
        const [label, color] = STATUS[inv.status];
        return (
          <Card key={inv.id}>
            <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <Row style={{ flexWrap: "nowrap", flex: 1 }}>
                <Avatar name={inv.user?.name} />
                <View style={{ flex: 1 }}>
                  <H2>{inv.user?.name}</H2>
                  <Muted>Flat {inv.user?.flat} · {inv.invoiceNo} · {inv.month}</Muted>
                </View>
              </Row>
              <Badge text={label} color={color} />
            </Row>
            <Text style={{ fontSize: 22, fontWeight: "800", marginTop: 10, color: C.text }}>{money(inv.amount)}</Text>
            {inv.method && <Muted>{METHOD_LABEL[inv.method]}{inv.reference ? ` · ref ${inv.reference}` : ""}</Muted>}
            {inv.receiptNo && <Muted>Receipt {inv.receiptNo}</Muted>}
            <Row style={{ marginTop: 12 }}>
              {inv.status === "submitted" && (
                <>
                  <Btn small kind="green" icon="checkmark" title="Approve" onPress={() => act(inv.id, "approve")} />
                  <Btn small kind="red" icon="close" title="Reject" onPress={() => act(inv.id, "reject")} />
                </>
              )}
              {inv.status === "unpaid" && <Btn small kind="outline" title="Mark paid (cash)" onPress={() => act(inv.id, "approve", { method: "cash" })} />}
              <PdfButton path={`/invoices/${inv.id}/pdf-link`} title={inv.status === "paid" ? "Receipt PDF" : "Invoice PDF"} />
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
