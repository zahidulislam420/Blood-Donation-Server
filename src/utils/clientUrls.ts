export function getClientUrls(): string[] {
  return (process.env.CLIENT_URL ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
}
