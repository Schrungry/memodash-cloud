// The legacy NOS hostname fails HTTPS; this CDN serves the same original files over TLS.
export function wordPictureUrl(picture?: string): string | null {
  if (!picture) return null;
  try {
    const url = new URL(picture);
    if (url.hostname === "ydschool-online.nos.netease.com" && ["http:", "https:"].includes(url.protocol)) {
      url.protocol = "https:";
      url.hostname = "ydschool-online.nosdn.127.net";
    }
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
