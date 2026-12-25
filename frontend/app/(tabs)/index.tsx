import React, { useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../lib/auth";
import { api, dateStr, METHOD_LABEL, money } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { PdfButton } from "../../components/PdfButton";
import { Badge, Banner, Btn, C, Card, Chip, Empty, ErrorText, H2, Input, Muted, Receipt, Row, Screen, Success, Tile, Tiles } from "../../components/ui";

const STATUS: Record<string, [string, string]> = {
  unpaid: ["Unpaid", C.red],
  submitted: ["Waiting for confirmation", C.amber],
  paid: ["Paid", C.green],
};
const METHODS = ["cash", "easypaisa", "jazzcash"];

export default function Home() {
  const { user } = useAuth();
  if (user?.role === "superadmin") return <SuperOverview />;
  if (user?.role === "admin") return user.feeStatus === "paid" ? <AdminOverview /> : <FeeScreen />;
  return <ResidentMaintenance />;
}

/* ------------------------- SUPER ADMIN: overview ------------------------- */
function SuperOverview() {
  const { data: s, error, reload } = useLoad<any>(() => api("/super/stats"), null);
  return (
    <Screen title="Platform overview" subtitle="All buildings on LivingSync" onRefresh={reload}>
      <ErrorText text={error} />
      {s && (
        <Tiles>
          <Tile label="Buildings" value={s.total} icon="business" />
          <Tile label="Active buildings" value={s.active} icon="checkmark-circle" color={C.green} />
          <Tile label="Fees to verify" value={s.toVerify} icon="hourglass" color={C.amber} />
          <Tile label="Fee unpaid" value={s.unpaid} icon="alert-circle" color={C.red} />
          <Tile label="Fees collected" value={money(s.collected)} icon="wallet" color={C.green} />
          <Tile label="Building admins" value={s.admins} icon="people" />
        </Tiles>
      )}
      {s && s.adminList && s.adminList.length > 0 && (
        <Card style={{ marginTop: 12 }}>
          <H2>Building admins</H2>
          {s.adminList.map((a: any) => (
            <AdminRow key={a.id} a={a} onChanged={reload} />
          ))}
        </Card>
      )}
      {s && s.toVerify > 0 && <Banner kind="warn" text={`${s.toVerify} building fee payment(s) are waiting for you. Open the Buildings tab to confirm.`} />}
    </Screen>
  );
}

// one building admin: the super admin can set a new password here
function AdminRow({ a, onChanged }: { a: any; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const send = async (body: any, done: string) => {
    setErr("");
    setMsg("");
    try {
      await api(`/super/admins/${a.id}`, "PATCH", body);
      setMsg(done);
      setOpen(false);
      setPassword("");
      onChanged();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <View style={{ paddingVertical: 8 }}>
      <Text style={{ fontWeight: "700", fontSize: 15 }}>{a.name}</Text>
      <Muted>{a.email} · {a.building}</Muted>
      {a.resetRequested && <Banner kind="warn" text="Forgot password. Set a new one and share it with them." />}
      <Success text={msg} />
      <ErrorText text={err} />
      {open ? (
        <View style={{ marginTop: 8 }}>
          <Input label="New password (share it with them)" value={password} onChangeText={setPassword} />
          <Row>
            <Btn small kind="green" icon="checkmark" title="Save" onPress={() => (password ? send({ password }, "New password saved.") : setErr("Enter a new password"))} />
            <Btn small kind="outline" title="Cancel" onPress={() => setOpen(false)} />
          </Row>
        </View>
      ) : (
        <Row style={{ marginTop: 8 }}>
          <Btn small kind="ghost" icon="key-outline" title="Set new password" onPress={() => setOpen(true)} />
          {a.resetRequested && <Btn small kind="outline" title="Ignore request" onPress={() => send({ ignoreReset: true }, "")} />}
        </Row>
      )}
    </View>
  );
}

/* ------------------------- BUILDING ADMIN: overview ------------------------- */
function AdminOverview() {
  const { user } = useAuth();
  const { data: s, error, reload } = useLoad<any>(() => api("/stats"), null);
  return (
    <Screen title={user?.building || "Dashboard"} subtitle={`Welcome, ${user?.name}`} onRefresh={reload}>
      <ErrorText text={error} />
      {s && (
        <>
          <Tiles>
            <Tile label="Residents" value={s.residents} icon="people" />
            <Tile label="Collected" value={money(s.collected)} icon="wallet" color={C.green} />
            <Tile label="Unpaid invoices" value={s.unpaid} icon="document-text" color={C.red} />
            <Tile label="Payments to verify" value={s.toVerify} icon="hourglass" color={C.amber} />
            <Tile label="Open complaints" value={s.openComplaints} icon="megaphone" color={C.red} />
            <Tile label="Parking assigned" value={`${s.parkingAssigned}/${s.parkingTotal}`} icon="car" />
          </Tiles>
          {s.toVerify > 0 && <Banner kind="warn" text={`${s.toVerify} payment(s) need your approval in the Invoices tab.`} />}
          {s.resetRequests > 0 && <Banner kind="warn" text={`${s.resetRequests} member(s) forgot their password. Set a new one in the Members tab.`} />}
          {s.openComplaints > 0 && <Banner kind="info" text={`${s.openComplaints} complaint(s) are still open.`} />}
        </>
      )}
    </Screen>
  );
}

/* ------------- BUILDING ADMIN: pay the registration fee first ------------- */
function FeeScreen() {
  const { refresh, user } = useAuth();
  const { data: fee, error, reload } = useLoad<any>(() => api("/building/fee"), null);
  const [method, setMethod] = useState("cash");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const check = async () => {
    await refresh(); // if the super admin confirmed, the app opens up automatically
    await reload();
  };
  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await api("/building/fee/pay", "POST", { method, reference: ref });
      await reload();
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  const [label, color] = STATUS[fee?.status || "unpaid"];
  const number = method === "easypaisa" ? fee?.platform?.easypaisaNumber : method === "jazzcash" ? fee?.platform?.jazzcashNumber : null;

  return (
    <Screen title="Activate your building" subtitle={`Welcome, ${user?.name}`} onRefresh={check}>
      <ErrorText text={error} />
      {fee && (
        <Card>
          <Row style={{ justifyContent: "space-between" }}>
            <H2>{fee.building}</H2>
            <Badge text={label} color={color} />
          </Row>
          <Muted>One-time building registration fee</Muted>
          <Text style={{ fontSize: 32, fontWeight: "800", color: C.text, marginVertical: 8 }}>{money(fee.amount)}</Text>

          {fee.status === "submitted" && (
            <>
              <Banner kind="info" text={`You paid via ${METHOD_LABEL[fee.method]}${fee.reference ? ` (ref: ${fee.reference})` : ""}. Your building goes live as soon as the platform confirms it.`} />
              <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
                <Btn title="Check status" icon="refresh" onPress={check} />
              </View>
            </>
          )}

          {fee.status === "unpaid" && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ fontWeight: "700", color: C.text, marginBottom: 8 }}>Choose payment method</Text>
              <Row style={{ marginBottom: 12 }}>
                {METHODS.map((m) => (
                  <Chip key={m} label={METHOD_LABEL[m]} active={method === m} onPress={() => setMethod(m)} />
                ))}
              </Row>
              {method === "cash" ? (
                <Banner kind="info">
                  <Text style={{ color: C.primary, fontWeight: "600" }}>{fee.platform?.cashNote}</Text>
                  <Text style={{ color: C.primary, fontSize: 13, marginTop: 2 }}>Tap confirm, then hand over {money(fee.amount)}.</Text>
                </Banner>
              ) : (
                <>
                  <Card style={{ backgroundColor: C.primarySoft, borderColor: "#c7d2fe" }}>
                    <Muted>Send {money(fee.amount)} to this {METHOD_LABEL[method]} number</Muted>
                    <Text selectable style={{ fontSize: 24, fontWeight: "800", color: C.primary, marginTop: 4 }}>{number}</Text>
                  </Card>
                  <Input label="Transaction ID" value={ref} onChangeText={setRef} placeholder="e.g. 1234567890" />
                </>
              )}
              <ErrorText text={err} />
              <Btn title={busy ? "Please wait..." : "I have paid"} icon="checkmark" onPress={submit} disabled={busy} kind="green" full />
            </View>
          )}

          <View style={{ marginTop: 14, alignSelf: "flex-start" }}>
            <PdfButton path="/building/fee/pdf-link" title="Download invoice (PDF)" />
          </View>
        </Card>
      )}
    </Screen>
  );
}

/* ------------------------ RESIDENT: maintenance ------------------------ */
function ResidentMaintenance() {
  const { user } = useAuth();
  const { data: invoices, error, reload } = useLoad<any[]>(() => api("/invoices"), []);
  const { data: settings } = useLoad<any>(() => api("/settings"), null);
  const due = invoices.filter((i) => i.status === "unpaid").reduce((a, i) => a + i.amount, 0);

  return (
    <Screen title="My maintenance" subtitle={`${user?.name} · Flat ${user?.flat} · ${user?.building}`} onRefresh={reload}>
      <ErrorText text={error} />
      {due > 0 && <Banner kind="warn" text={`You have ${money(due)} pending.`} />}
      {invoices.length === 0 && <Empty text="No invoices yet." icon="receipt-outline" />}
      {invoices.map((inv) => (
        <InvoiceCard key={inv.id} inv={inv} settings={settings} onChanged={reload} />
      ))}
    </Screen>
  );
}

function InvoiceCard({ inv, settings, onChanged }: any) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("cash");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [label, color] = STATUS[inv.status];

  const number = method === "easypaisa" ? settings?.easypaisaNumber : method === "jazzcash" ? settings?.jazzcashNumber : null;

  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await api(`/invoices/${inv.id}/pay`, "POST", { method, reference: ref });
      setOpen(false);
      onChanged();
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <H2>{inv.invoiceNo}</H2>
        <Badge text={label} color={color} />
      </Row>
      <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>{money(inv.amount)}</Text>
      <Muted>Maintenance for {inv.month} · Due {inv.dueDate}</Muted>

      {inv.status === "submitted" && <Banner kind="info" text={`You paid via ${METHOD_LABEL[inv.method]} (ref: ${inv.reference || "-"}). The admin will confirm soon.`} />}

      {inv.status === "paid" && (
        <Receipt
          title="Payment receipt"
          lines={[
            ["Receipt no.", inv.receiptNo],
            ["Invoice", inv.invoiceNo],
            ["Amount", money(inv.amount)],
            ["Method", METHOD_LABEL[inv.method]],
            ["Paid on", dateStr(inv.paidAt)],
          ]}
        />
      )}

      <Row style={{ marginTop: 12 }}>
        {inv.status === "unpaid" && !open && <Btn title="Pay now" icon="card" onPress={() => setOpen(true)} />}
        <PdfButton path={`/invoices/${inv.id}/pdf-link`} title={inv.status === "paid" ? "Download receipt (PDF)" : "Download invoice (PDF)"} />
      </Row>

      {inv.status === "unpaid" && open && (
        <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 14 }}>
          <Text style={{ fontWeight: "700", color: C.text, marginBottom: 8 }}>Choose payment method</Text>
          <Row style={{ marginBottom: 12 }}>
            {METHODS.map((m) => (
              <Chip key={m} label={METHOD_LABEL[m]} active={method === m} onPress={() => setMethod(m)} />
            ))}
          </Row>
          {method === "cash" ? (
            <Banner kind="info">
              <Text style={{ color: C.primary, fontWeight: "600" }}>{settings?.cashNote || "Pay cash at the society office."}</Text>
              <Text style={{ color: C.primary, fontSize: 13, marginTop: 2 }}>Tap confirm, then hand over {money(inv.amount)}. The admin will issue your receipt.</Text>
            </Banner>
          ) : (
            <>
              <Card style={{ backgroundColor: C.primarySoft, borderColor: "#c7d2fe" }}>
                <Muted>Send {money(inv.amount)} to this {METHOD_LABEL[method]} number</Muted>
                <Text selectable style={{ fontSize: 24, fontWeight: "800", color: C.primary, marginTop: 4 }}>{number}</Text>
              </Card>
              <Input label="Transaction ID" value={ref} onChangeText={setRef} placeholder="e.g. 1234567890" />
            </>
          )}
          <ErrorText text={err} />
          <Row>
            <Btn title={busy ? "Please wait..." : "I have paid"} icon="checkmark" onPress={submit} disabled={busy} kind="green" />
            <Btn title="Cancel" onPress={() => setOpen(false)} kind="outline" />
          </Row>
        </View>
      )}
    </Card>
  );
}
