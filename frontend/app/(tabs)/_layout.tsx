import React from "react";
import { useWindowDimensions } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth";
import { C } from "../../components/ui";

export default function TabsLayout() {
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const sup = user?.role === "superadmin";
  const admin = user?.role === "admin";
  const pending = admin && user?.feeStatus !== "paid"; // building fee not confirmed yet
  const icon = (name: any) => ({ color, size }: any) => <Ionicons name={name} size={size} color={color} />;
  const show = (yes: boolean) => (yes ? undefined : null);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: "#94a3b8",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarStyle: { backgroundColor: "#fff", borderColor: C.border, ...(wide ? {} : { height: 66, paddingTop: 6, paddingBottom: 10 }) },
        ...(wide ? { tabBarPosition: "left" as const, tabBarVariant: "material" as const, tabBarLabelPosition: "below-icon" as const } : {}),
      }}
    >
      <Tabs.Screen name="index" options={{ title: sup ? "Overview" : pending ? "Registration" : admin ? "Overview" : "Maintenance", tabBarIcon: icon(sup || admin ? "grid" : "receipt") }} />
      <Tabs.Screen name="invoices" options={{ title: "Invoices", href: show(admin && !pending), tabBarIcon: icon("cash") }} />
      <Tabs.Screen name="members" options={{ title: "Members", href: show(admin && !pending), tabBarIcon: icon("people") }} />
      <Tabs.Screen name="buildings" options={{ title: "Buildings", href: show(sup), tabBarIcon: icon("business") }} />
      <Tabs.Screen name="complaints" options={{ title: "Complaints", href: show(!sup && !pending), tabBarIcon: icon("megaphone") }} />
      <Tabs.Screen name="parking" options={{ title: "Parking", href: show(!sup && !pending), tabBarIcon: icon("car") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
