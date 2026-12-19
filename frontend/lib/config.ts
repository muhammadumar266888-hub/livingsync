import Constants from "expo-constants";
import { Platform } from "react-native";

// Where the backend lives:
//  1. EXPO_PUBLIC_API_URL (set this on Vercel / in frontend/.env)
//  2. web on localhost  -> http://localhost:8001
//  3. web elsewhere     -> same address as the site
//  4. phone (Expo Go)   -> the laptop's LAN IP that Expo already uses, port 8001
const host = Constants.expoConfig?.hostUri?.split(":")[0];
const isLocalWeb = () => /^(localhost|127\.0\.0\.1|192\.168\.|10\.)/.test(window.location.hostname);

export const API_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "web"
    ? isLocalWeb()
      ? `http://${window.location.hostname}:8001`
      : window.location.origin
    : `http://${host || "localhost"}:8001`)
).replace(/\/+$/, "");
