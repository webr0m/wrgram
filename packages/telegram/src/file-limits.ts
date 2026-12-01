/** Telegram's per-file limits. Receiving a Premium file does not require Premium. */
// Official FileLoader uses 2000/4000 MiB and an exclusive upper bound for sending.
export const TELEGRAM_DOWNLOAD_LIMIT = 4000 * 1024 * 1024;
export const TELEGRAM_STANDARD_UPLOAD_LIMIT = 2000 * 1024 * 1024 - 1;
export const TELEGRAM_PREMIUM_UPLOAD_LIMIT = 4000 * 1024 * 1024 - 1;
/** Small bounded requests, below Cloudflare's body and Worker memory limits. */
export const WEB_UPLOAD_CHUNK_SIZE = 16 * 1024 * 1024;
export const telegramUploadLimit = (premium: boolean): number => premium ? TELEGRAM_PREMIUM_UPLOAD_LIMIT : TELEGRAM_STANDARD_UPLOAD_LIMIT;
