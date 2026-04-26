export function resolvePhotoUrl(photoUrl: string | null | undefined): string {
  if (!photoUrl) return "";
  if (photoUrl.startsWith("/objects/")) {
    return `/api/storage${photoUrl}`;
  }
  return photoUrl;
}
