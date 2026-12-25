import React, { useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

export const C = {
  primary: "#4f46e5",
  primaryDark: "#3730a3",
  primarySoft: "#eef2ff",
  navy: "#0f172a",
  bg: "#f4f6fb",
  card: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  border: "#e2e8f0",
  green: "#059669",
  greenSoft: "#ecfdf5",
  red: "#dc2626",
  redSoft: "#fef2f2",
  amber: "#d97706",
  amberSoft: "#fffbeb",
};

const FONT: string | undefined = Platform.OS === "web" ? "'Plus Jakarta Sans', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif" : undefined;

if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("ls-font")) {
  const l = document.createElement("link");
  l.id = "ls-font";
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap";
  document.head.appendChild(l);
  const st = document.createElement("style");
  st.textContent = "body{-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}input,textarea,select,button{font-family:inherit}input:focus,textarea:focus{outline:none!important;border-color:#4f46e5!important;box-shadow:0 0 0 4px rgba(79,70,229,.14)}[role=button]{transition:transform .12s ease,filter .12s ease}[role=button]:hover{filter:brightness(1.04)}[role=button]:active{transform:scale(.98)}";
  document.head.appendChild(st);
}

const shadow = { shadowColor: "#0f172a", shadowOpacity: 0.07, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3 };

/* ------------------------------ layout ------------------------------ */
export function Screen({
  title,
  subtitle,
  children,
  onRefresh,
  refreshing,
  right,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 18, paddingBottom: 48, maxWidth: 820, width: "100%", alignSelf: "center" }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={s.h1}>{title}</Text>
          {subtitle ? <Text style={{ color: C.muted, fontSize: 14, marginTop: 2 }}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

export const Card = ({ children, style }: { children: React.ReactNode; style?: any }) => <View style={[s.card, style]}>{children}</View>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text style={s.h2}>{children}</Text>;
export const SectionTitle = ({ children }: { children: React.ReactNode }) => <Text style={s.section}>{children}</Text>;
export const Muted = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <Text style={[{ color: C.muted, fontSize: 13, lineHeight: 19 }, style]}>{children}</Text>
);
export const Row = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }, style]}>{children}</View>
);
export const Loading = () => (
  <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}>
    <ActivityIndicator size="large" color={C.primary} />
  </View>
);

/* ------------------------------ feedback ------------------------------ */
const BANNER = {
  error: { bg: C.redSoft, fg: C.red, icon: "alert-circle" },
  success: { bg: C.greenSoft, fg: C.green, icon: "checkmark-circle" },
  warn: { bg: C.amberSoft, fg: C.amber, icon: "information-circle" },
  info: { bg: C.primarySoft, fg: C.primary, icon: "information-circle" },
} as const;

export function Banner({ text, kind = "info", children }: { text?: string; kind?: keyof typeof BANNER; children?: React.ReactNode }) {
  if (!text && !children) return null;
  const b = BANNER[kind];
  return (
    <View style={{ flexDirection: "row", gap: 8, backgroundColor: b.bg, borderRadius: 12, padding: 12, marginVertical: 6, alignItems: "flex-start" }}>
      <Ionicons name={b.icon as any} size={18} color={b.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        {text ? <Text style={{ color: b.fg, fontSize: 13.5, fontWeight: "600", lineHeight: 19 }}>{text}</Text> : null}
        {children}
      </View>
    </View>
  );
}
export const ErrorText = ({ text }: { text?: string }) => <Banner text={text} kind="error" />;
export const Success = ({ text }: { text?: string }) => <Banner text={text} kind="success" />;

export function Empty({ text, icon = "file-tray-outline" }: { text: string; icon?: any }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 36 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
        <Ionicons name={icon} size={28} color={C.primary} />
      </View>
      <Text style={{ color: C.muted, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

/* ------------------------------ form ------------------------------ */
export function Input(props: TextInputProps & { label?: string }) {
  const [focus, setFocus] = useState(false);
  const [hide, setHide] = useState(true);
  const secure = !!props.secureTextEntry;
  return (
    <View style={{ marginBottom: 12 }}>
      {props.label ? <Text style={s.label}>{props.label}</Text> : null}
      <View>
        <TextInput
          placeholderTextColor="#94a3b8"
          {...props}
          secureTextEntry={secure && hide}
          onFocus={(e) => {
            setFocus(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            props.onBlur?.(e);
          }}
          style={[
            s.input,
            focus && { borderColor: C.primary, backgroundColor: "#fff" },
            props.multiline && { height: 96, textAlignVertical: "top" },
            secure && { paddingRight: 44 },
            props.style,
            { outlineStyle: "none" } as any,
          ]}
        />
        {secure && (
          <TouchableOpacity onPress={() => setHide(!hide)} style={{ position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" }} hitSlop={8}>
            <Ionicons name={hide ? "eye-outline" : "eye-off-outline"} size={20} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

type Kind = "primary" | "green" | "red" | "ghost" | "outline";
export function Btn({
  title,
  onPress,
  kind = "primary",
  disabled,
  small,
  icon,
  full,
}: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
  small?: boolean;
  icon?: any;
  full?: boolean;
}) {
  const bg = kind === "green" ? C.green : kind === "red" ? C.red : kind === "ghost" ? C.primarySoft : kind === "outline" ? "#fff" : C.primary;
  const fg = kind === "ghost" ? C.primary : kind === "outline" ? C.text : "#fff";
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.55 : 1 },
        kind === "outline" && { borderWidth: 1, borderColor: C.border },
        small && { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
        full && { alignSelf: "stretch" },
      ]}
    >
      {icon ? <Ionicons name={icon} size={small ? 15 : 17} color={fg} style={{ marginRight: 6 }} /> : null}
      <Text style={{ fontFamily: FONT, color: fg, fontWeight: "700", fontSize: small ? 13 : 15 }}>{title}</Text>
    </TouchableOpacity>
  );
}

export function Badge({ text, color }: { text: string; color: string }) {
  return (
    <View style={{ backgroundColor: color + "1f", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color, fontWeight: "700", fontSize: 12 }}>{text}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[s.chip, active && { backgroundColor: C.primary, borderColor: C.primary }]}>
      <Text style={{ color: active ? "#fff" : C.text, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ------------------------------ data display ------------------------------ */
export function Avatar({ name, size = 40, color = C.primary }: { name?: string; size?: number; color?: string }) {
  const t = (name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + "1f", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color, fontWeight: "800", fontSize: size * 0.38 }}>{t}</Text>
    </View>
  );
}

export function Tile({ label, value, icon, color = C.primary }: { label: string; value: any; icon?: any; color?: string }) {
  return (
    <View style={[s.card, { width: "48.5%", marginBottom: 12 }]}>
      {icon ? (
        <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: color + "1a", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
          <Ionicons name={icon} size={21} color={color} />
        </View>
      ) : null}
      <Text style={{ fontFamily: FONT, fontSize: 26, fontWeight: "800", color: C.text, letterSpacing: -0.5 }}>{value}</Text>
      <Text style={{ fontFamily: FONT, color: C.muted, fontSize: 13, marginTop: 2, fontWeight: "500" }}>{label}</Text>
    </View>
  );
}
export const Tiles = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>{children}</View>
);

export function Receipt({ lines, title = "Receipt" }: { lines: [string, string][]; title?: string }) {
  return (
    <View style={s.receipt}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Ionicons name="checkmark-circle" size={18} color={C.green} />
        <Text style={{ fontWeight: "800", color: C.green }}>{title}</Text>
      </View>
      {lines.map(([k, v]) => (
        <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>{k}</Text>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: "600", flexShrink: 1, textAlign: "right", marginLeft: 12 }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  h1: { fontFamily: FONT, fontSize: 28, fontWeight: "800", color: C.text, letterSpacing: -0.3 },
  h2: { fontFamily: FONT, fontSize: 16, fontWeight: "700", color: C.text, marginBottom: 6, flexShrink: 1 },
  section: { fontFamily: FONT, fontSize: 13, fontWeight: "700", color: C.muted, textTransform: "uppercase", letterSpacing: 0.8, marginTop: 8, marginBottom: 10 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: C.border, ...shadow },
  label: { fontFamily: FONT, fontSize: 13, color: C.text, marginBottom: 6, fontWeight: "600" },
  input: { fontFamily: FONT, backgroundColor: "#f8fafc", borderWidth: 1.5, borderColor: C.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.text },
  btn: { flexDirection: "row", paddingVertical: 14, paddingHorizontal: 22, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff" },
  receipt: { backgroundColor: C.greenSoft, borderColor: "#a7f3d0", borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 12 },
});
