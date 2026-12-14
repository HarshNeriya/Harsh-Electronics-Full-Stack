import axios from "axios";

export const backendEnabled = import.meta.env.VITE_BACKEND_ENABLED === "true";
const configuredApiUrl = (import.meta.env.VITE_API_URL || "").replace(
  /\/+$/,
  "",
);
export const apiBaseUrl = /\/api$/i.test(configuredApiUrl)
  ? configuredApiUrl
  : configuredApiUrl + "/api";
export const backend = axios.create({
  baseURL: apiBaseUrl,
  timeout: 15000,
  withCredentials: true,
});
export function apiError(error) {
  return (
    error.response?.data?.error ||
    "Unable to reach the store server. Try again."
  );
}
