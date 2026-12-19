import { Linking, Platform } from "react-native";
import { api } from "./api";
import { API_URL } from "./config";

// Asks the backend for a short-lived PDF link, then downloads / opens it.
export async function openPdf(linkPath: string) {
  const { url } = await api<{ url: string }>(linkPath);
  const full = `${API_URL}${url}`;
  if (Platform.OS === "web") window.location.assign(full);
  else await Linking.openURL(full);
}
