import React, { useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../../lib/auth";
import { api, dateStr } from "../../lib/api";
import { API_URL } from "../../lib/config";
import { useLoad } from "../../lib/useLoad";
import { Avatar, Badge, Btn, C, Card, Empty, ErrorText, H2, Input, Muted, Receipt, Row, Screen, SectionTitle } from "../../components/ui";

const STATUS: Record<string, [string, string]> = { open: ["Open", C.red], in_progress: ["In progress", C.amber], resolved: ["Resolved", C.green] };

// photo thumbnail: tap to open it full screen
function PhotoView({ uri }: { uri: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Open photo">
        <Image source={{ uri }} style={{ width: "100%", height: 200, borderRadius: 12, marginTop: 10, backgroundColor: C.border }} resizeMode="cover" />
        <View style={{ position: "absolute", right: 10, bottom: 10, backgroundColor: "rgba(15,23,42,0.7)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>Tap to enlarge</Text>
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", padding: 12 }}>
          <Image source={{ uri }} style={{ width: "100%", height: "88%" }} resizeMode="contain" />
          <View style={{ position: "absolute", top: 24, right: 20, backgroundColor: "#fff", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Text style={{ fontWeight: "800", color: "#0f172a" }}>Close</Text>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export default function Complaints() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const { data: list, error, reload } = useLoad<any[]>(() => api("/complaints"), []);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<any>(null);

  const pick = async (camera: boolean) => {
    setErr("");
    try {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return setErr(camera ? "Camera permission is needed to take a photo" : "Gallery permission is needed to choose a photo");
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.4, base64: true };
      const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      const a = !r.canceled ? r.assets?.[0] : null;
      if (a?.base64) setPhoto({ uri: a.uri, base64: a.base64 });
    } catch {
      setErr("Could not open the camera / gallery on this device");
    }
  };

  const submit = async () => {
    if (!title.trim() || !description.trim()) return setErr("Add a title and the details of the problem");
    setBusy(true);
    setErr("");
    try {
      const c = await api("/complaints", "POST", { title, description, imageBase64: photo?.base64 });
      setLast(c);
      setTitle("");
      setDescription("");
      setPhoto(null);
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };
  const setStatus = async (id: string, status: string) => {
    try {
      await api(`/complaints/${id}`, "PATCH", { status });
      reload();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <Screen title={admin ? "Complaint box" : "Complaints"} subtitle={admin ? "Everything your residents reported" : "Report a problem to your building admin"} onRefresh={reload}>
      {!admin && (
        <Card>
          <H2>New complaint</H2>
          <Input label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Street light broken" />
          <Input label="Details" value={description} onChangeText={setDescription} multiline placeholder="Describe the problem and where it is" />
          <Text style={{ fontSize: 13, color: C.text, fontWeight: "600", marginBottom: 6 }}>Photo (optional)</Text>
          {photo ? (
            <View style={{ marginBottom: 12 }}>
              <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 190, borderRadius: 12, backgroundColor: C.border }} resizeMode="cover" />
              <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
                <Btn small kind="outline" icon="trash-outline" title="Remove photo" onPress={() => setPhoto(null)} />
              </View>
            </View>
          ) : (
            <Row style={{ marginBottom: 12 }}>
              <Btn small kind="ghost" icon="camera-outline" title="Take photo" onPress={() => pick(true)} />
              <Btn small kind="ghost" icon="image-outline" title="Choose from gallery" onPress={() => pick(false)} />
            </Row>
          )}
          <ErrorText text={err} />
          <Btn title={busy ? "Sending..." : "Submit complaint"} icon="send" onPress={submit} disabled={busy} full />
          {last && (
            <Receipt
              title="Complaint received"
              lines={[
                ["Receipt no.", last.receiptNo],
                ["Title", last.title],
                ["Received", dateStr(last.receivedAt)],
                ["Status", "Open - admin notified"],
              ]}
            />
          )}
        </Card>
      )}

      <SectionTitle>{admin ? `All complaints (${list.length})` : "My complaints"}</SectionTitle>
      <ErrorText text={admin ? err || error : error} />
      {list.length === 0 && <Empty text="No complaints." icon="megaphone-outline" />}
      {list.map((c) => {
        const [label, color] = STATUS[c.status];
        return (
          <Card key={c.id}>
            <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <Row style={{ flexWrap: "nowrap", flex: 1 }}>
                {admin && <Avatar name={c.user?.name} />}
                <View style={{ flex: 1 }}>
                  <H2>{c.title}</H2>
                  <Muted>
                    {c.receiptNo} · {dateStr(c.receivedAt)}
                    {admin ? ` · ${c.user?.name} (Flat ${c.user?.flat})` : ""}
                  </Muted>
                </View>
              </Row>
              <Badge text={label} color={color} />
            </Row>
            <Text style={{ color: C.text, marginTop: 10, lineHeight: 21 }}>{c.description}</Text>
            {c.imageUrl ? <PhotoView uri={`${API_URL}${c.imageUrl}`} /> : null}
            {admin && (
              <Row style={{ marginTop: 12 }}>
                {c.status === "open" && <Btn small kind="ghost" icon="construct-outline" title="Start work" onPress={() => setStatus(c.id, "in_progress")} />}
                {c.status !== "resolved" && <Btn small kind="green" icon="checkmark" title="Mark resolved" onPress={() => setStatus(c.id, "resolved")} />}
                {c.status === "resolved" && <Btn small kind="outline" icon="refresh" title="Reopen" onPress={() => setStatus(c.id, "open")} />}
              </Row>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
