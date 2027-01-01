export const UPLOAD_LIMIT = 12 * 1024 * 1024;
export const PART_BYTES = 3_670_016; // comfortably below Vercel 4.5 MB with headers
export const partCount = (size: number) => Math.ceil(size / PART_BYTES);
export function expectedPartSize(total: number, part: number) {
  if (!Number.isInteger(total) || total < 1 || total > UPLOAD_LIMIT || !Number.isInteger(part) || part < 0 || part >= partCount(total)) return 0;
  return Math.min(PART_BYTES, total - part * PART_BYTES);
}
