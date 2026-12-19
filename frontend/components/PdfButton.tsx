import React, { useState } from "react";
import { View } from "react-native";
import { openPdf } from "../lib/pdf";
import { Btn, ErrorText } from "./ui";

export function PdfButton({ path, title }: { path: string; title: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await openPdf(path);
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };
  return (
    <View>
      <Btn small kind="ghost" icon="download-outline" title={busy ? "Opening..." : title} onPress={go} disabled={busy} />
      <ErrorText text={err} />
    </View>
  );
}
