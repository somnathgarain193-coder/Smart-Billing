// Allow only raster profile images from HTTPS URLs or bounded base64 data URLs.
export function safeImageSource(value) {
  if (typeof value !== "string") return "";
  const source = value.trim();
  if (!source || source.length > 2_000_000) return "";
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(source)) return source;
  try {
    const url = new URL(source);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}
