import React from "react";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "./ui";

const POINTS: [string, string][] = [
  ["receipt-outline", "Maintenance invoices with instant receipts"],
  ["megaphone-outline", "Complaint box with photos and status tracking"],
  ["car-outline", "Parking slots assigned to residents"],
  ["phone-portrait-outline", "Pay by Cash, EasyPaisa or JazzCash"],
];

export function Brand({ light }: { light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: light ? "#ffffff22" : C.primary, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="business" size={22} color="#fff" />
      </View>
      <Text style={{ fontSize: 24, fontWeight: "800", color: light ? "#fff" : C.text, letterSpacing: -0.4 }}>LivingSync</Text>
    </View>
  );
}

// Shared layout of the login and register screens: brand panel on wide screens, simple header on phones
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  return (
    <View style={{ flex: 1, flexDirection: wide ? "row" : "column", backgroundColor: C.bg }}>
      {wide && (
        <View style={{ flex: 1, backgroundColor: C.navy, padding: 56, justifyContent: "center" }}>
          <Brand light />
          <Text style={{ color: "#fff", fontSize: 36, fontWeight: "800", marginTop: 40, lineHeight: 44, letterSpacing: -0.6 }}>
            Run your society{"\n"}without the paperwork.
          </Text>
          <Text style={{ color: "#94a3b8", fontSize: 16, marginTop: 14, maxWidth: 420, lineHeight: 24 }}>
            One simple app for building admins and residents.
          </Text>
          <View style={{ marginTop: 32, gap: 16 }}>
            {POINTS.map(([icon, text]) => (
              <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: "#ffffff14", alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={icon as any} size={18} color="#a5b4fc" />
                </View>
                <Text style={{ color: "#e2e8f0", fontSize: 15 }}>{text}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 22, paddingVertical: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", maxWidth: 420, alignSelf: "center" }}>
          {!wide && (
            <View style={{ marginBottom: 26 }}>
              <Brand />
            </View>
          )}
          <Text style={{ fontSize: 28, fontWeight: "800", color: C.text, letterSpacing: -0.5 }}>{title}</Text>
          <Text style={{ color: C.muted, fontSize: 15, marginTop: 4, marginBottom: 22 }}>{subtitle}</Text>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}
