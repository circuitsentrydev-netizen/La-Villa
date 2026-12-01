import { API_BASE_URL } from "../config/api";

const API_ORIGIN = API_BASE_URL
  .replace(/\/api\/?$/i, "")
  .replace(/\/+$/, "");

export function getImageUrl(imagePath?: string | null): string {
  if (typeof imagePath !== "string" || !imagePath.trim()) return "";

  const path = imagePath.trim();

  try {
    const parsed = new URL(path);

    // Old /uploads files were stored on ephemeral server disk. Never request
    // those paths again; the UI will use a proper fallback image instead.
    if (/(?:^|\/)uploads\//i.test(parsed.pathname)) return "";

    if (
      parsed.hostname === "unsplash.com" &&
      parsed.pathname === "/"
    ) {
      return "";
    }

    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }

    return "";
  } catch {
    // Continue with relative paths.
  }

  const relativePath = path.replace(/^\/+/, "");

  if (!relativePath || /^uploads\//i.test(relativePath)) return "";

  return `${API_ORIGIN}/${relativePath}`;
}
