export const MAX_LISTING_PHOTO_BYTES = 256 * 1024;

export function validListingPhoto(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4 * Math.ceil(MAX_LISTING_PHOTO_BYTES / 3) + 24) return false;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const [, kind, payload] = match;
  if (payload.length % 4 !== 0 || payload.length * 3 / 4 - (payload.match(/=*$/)?.[0].length ?? 0) > MAX_LISTING_PHOTO_BYTES)
    return false;
  const header = atob(payload.slice(0, 16));
  if (kind === 'jpeg') return header.startsWith('\xff\xd8\xff');
  if (kind === 'png') return header.startsWith('\x89PNG\r\n\x1a\n');
  return header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP';
}
