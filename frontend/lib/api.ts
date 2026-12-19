import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./config";

export const TOKEN_KEY = "ls_token";

export async function api<T = any>(path: string, method = "GET", body?: any): Promise<T> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Cannot reach server at ${API_URL}. Is the backend running?`);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Something went wrong");
  return json;
}

export const money = (n: number) => `Rs ${Number(n).toLocaleString()}`;
export const dateStr = (iso?: string) => (iso ? new Date(iso).toLocaleString() : "-");
export const METHOD_LABEL: Record<string, string> = { cash: "Cash", easypaisa: "EasyPaisa", jazzcash: "JazzCash" };
