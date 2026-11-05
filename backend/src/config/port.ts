export const DEFAULT_PORT = 3000;

/** Parse the PORT env var; empty / missing -> DEFAULT_PORT, invalid -> throws. */
export function readPort(raw: string | undefined = process.env.PORT): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_PORT;

  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${raw}" - must be an integer between 1 and 65535`);
  }
  return port;
}
