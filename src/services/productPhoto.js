import { apiBaseUrl } from "./backend";

const types = ["image/jpeg", "image/png", "image/webp"];

export function productPhotoUrl(id, version) {
  if (!id || !version) return "";
  return (
    apiBaseUrl +
    "/products/" +
    encodeURIComponent(id) +
    "/photo?v=" +
    encodeURIComponent(version)
  );
}

export async function readProductPhoto(file) {
  if (!types.includes(file.type) || file.size > 2 * 1024 * 1024) {
    throw new Error("Choose a JPEG, PNG or WebP image up to 2 MB.");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ type: file.type, data: reader.result.split(",")[1] });
    reader.onerror = () =>
      reject(new Error("Unable to read the selected photo."));
    reader.readAsDataURL(file);
  });
}
