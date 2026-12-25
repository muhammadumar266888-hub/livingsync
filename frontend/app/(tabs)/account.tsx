import React, { useState } from "react";
import { View } from "react-native";
import { useAuth } from "../../lib/auth";
import { api, dateStr, METHOD_LABEL, money } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { PdfButton } from "../../components/PdfButton";
import { Avatar, Btn, C, Card, ErrorText, H2, Input, Muted, Receipt, Row, Screen, Success } from "../../components/ui";

function ChangePassword() {
  const { changePassword } = useAuth();
  const [p, setP] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setErr("");
    setMsg("");
    if (p.next.length < 6) return setErr("Password must be at least 6 characters");
    if (p.next !== p.again) return setErr("The two passwords do not match");
    setBusy(true);
    try {
      await changePassword(p.current, p.next);
      setP({ current: "", next: "", again: "" });
      setMsg("Password changed");
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <Card>
      <H2>Change password</H2>
      <Input label="Current password" value={p.current} onChangeText={(v) => setP({ ...p, current: v })} secureTextEntry />
      <Input label="New password" value={p.next} onChangeText={(v) => setP({ ...p, next: v })} secureTextEntry placeholder="At least 6 characters" />
      <Input label="Confirm new password" value={p.again} onChangeText={(v) => setP({ ...p, again: v })} secureTextEntry onSubmitEditing={save} />
      <Success text={msg} />
      <ErrorText text={err} />
      <Btn title={busy ? "Please wait..." : "Change password"} icon="key-outline" onPress={save} disabled={busy} />
    </Card>
  );
}

export default function Account() {
  const { user, logout } = useAuth();
  const sup = user?.role === "superadmin";
  const admin = user?.role === "admin";
  const active = admin && user?.feeStatus === "paid";

  // super admin edits platform settings (fee + numbers for fee payments); active building admin edits the building's payment numbers
  const { data: s, reload } = useLoad<any>(() => (sup ? api("/super/settings") : active ? api("/settings") : Promise.resolve(null)), null);
  const { data: fee } = useLoad<any>(() => (admin ? api("/building/fee") : Promise.resolve(null)), null);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const f = form || s;
  const set = (k: string) => (v: string) => setForm({ ...f, [k]: v });
  const fields: [string, string, any][] = sup
    ? [
        ["feeAmount", "Building registration fee (Rs)", "numeric"],
        ["easypaisaNumber", "EasyPaisa number (for fee payments)", "phone-pad"],
        ["jazzcashNumber", "JazzCash number (for fee payments)", "phone-pad"],
        ["cashNote", "Cash instructions", undefined],
      ]
    : [
        ["easypaisaNumber", "EasyPaisa number", "phone-pad"],
        ["jazzcashNumber", "JazzCash number", "phone-pad"],
        ["cashNote", "Cash instructions", undefined],
      ];

  const save = async () => {
    setErr("");
    setMsg("");
    try {
      await api(sup ? "/super/settings" : "/settings", "PUT", f);
      setMsg("Saved");
      setForm(null);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <Screen title="Account">
      <Card>
        <Row style={{ flexWrap: "nowrap", gap: 14 }}>
          <Avatar name={user?.name} size={56} />
          <View style={{ flex: 1 }}>
            <H2>{user?.name}</H2>
            <Muted>{user?.email}</Muted>
            <Muted>
              {sup ? "Super admin" : admin ? `Building admin · ${user?.building}` : `Resident · Flat ${user?.flat} · ${user?.building}`}
            </Muted>
          </View>
        </Row>
      </Card>

      {admin && fee?.status === "paid" && (
        <Card>
          <H2>Registration fee</H2>
          <Receipt
            title="Fee receipt"
            lines={[
              ["Receipt no.", fee.receiptNo || "-"],
              ["Amount", money(fee.amount)],
              ["Method", fee.method ? METHOD_LABEL[fee.method] : "-"],
              ["Paid on", dateStr(fee.paidAt)],
            ]}
          />
          <View style={{ marginTop: 12, alignSelf: "flex-start" }}>
            <PdfButton path="/building/fee/pdf-link" title="Download fee receipt (PDF)" />
          </View>
        </Card>
      )}

      {(sup || active) && f && (
        <Card>
          <H2>{sup ? "Platform settings" : "Payment details"}</H2>
          <Muted style={{ marginBottom: 12 }}>{sup ? "Building admins see these when they pay the registration fee." : "Residents see these when they pay maintenance."}</Muted>
          {fields.map(([k, label, kb]) => (
            <Input key={k} label={label} value={String(f[k] ?? "")} onChangeText={set(k)} keyboardType={kb} />
          ))}
          <Success text={msg} />
          <ErrorText text={err} />
          <Btn title="Save changes" icon="save-outline" onPress={save} />
        </Card>
      )}

      <ChangePassword />

      <Btn title="Sign out" icon="log-out-outline" kind="outline" onPress={logout} full />
    </Screen>
  );
}
