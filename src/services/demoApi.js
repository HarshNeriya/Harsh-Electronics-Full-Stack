import axios from "axios";
import { apiBaseUrl } from "./backend";

// Reserved for the production API. Demo records stay in the current browser.
export const api = axios.create({ baseURL: apiBaseUrl, timeout: 10000 });
export function newReference(prefix) {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return prefix + "-" + suffix.toUpperCase();
}
export function orderMessage(items, total) {
  return [
    "Hello Harsh Electronics, I would like to order these items.",
    ...items.map(
      ({ product, quantity }) =>
        product.name + " (" + product.part + ") × " + quantity,
    ),
    "Estimated total: INR " + total,
    "Please confirm stock, compatibility and the final amount.",
  ].join("\n");
}
export function repairMessage(fields, hasPhoto) {
  const labels = {
    name: "Name",
    phone: "Mobile",
    email: "Email",
    brand: "Brand",
    model: "Model",
    type: "TV type",
    size: "Screen size",
    problem: "Problem",
    details: "Description",
    address: "Address",
    date: "Preferred date",
  };
  return [
    "Hello Harsh Electronics, I would like to request a TV repair.",
    ...Object.entries(labels)
      .filter(([key]) => fields[key])
      .map(([key, label]) => label + ": " + fields[key]),
    ...(hasPhoto ? ["I will attach the TV photo in WhatsApp."] : []),
  ].join("\n");
}
