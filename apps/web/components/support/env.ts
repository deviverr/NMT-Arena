/**
 * Reads an env var at request time. Dynamic key access prevents Next from inlining
 * NEXT_PUBLIC_* values at build time, so store/donation links can be changed by
 * restarting the container without rebuilding the image.
 */
export function runtimeEnv(name: string): string | null {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}
