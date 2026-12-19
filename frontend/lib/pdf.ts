import { Linking, Platform } from "react-native";
import { api } from "./api";
import { API_URL } from "./config";

// Asks the backend for a short-lived PDF link, then downloads / opens it.
export async function openPdf(linkPath: string) {
  const { url } = await api<{ url: string }>(linkPath);
  const full = `${API_URL}${url}`;
  if (Platform.OS !== "web") {
    await Linking.openURL(full);
    return;
  }

  let res: Response;
  try {
    res = await fetch(full);
  } catch {
    throw new Error("Could not reach the server to download the PDF.");
  }
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.includes("pdf")) throw new Error("The PDF could not be created. Please try again.");

  const blob = await res.blob();
  const name = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") || "")?.[1] || "document.pdf";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
