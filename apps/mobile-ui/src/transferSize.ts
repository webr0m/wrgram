export function transferSize(value: number): string {
  const size = Number.isFinite(value) && value > 0 ? value : 0;
  if (size >= 1024 ** 3) return `${(size / 1024 ** 3).toFixed(1)} GB`;
  if (size >= 1024 ** 2) return `${(size / 1024 ** 2).toFixed(1)} MB`;
  return size > 0 ? `${Math.ceil(size / 1024)} KB` : '0 B';
}
