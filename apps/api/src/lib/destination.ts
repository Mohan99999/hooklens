// First layer of SSRF defence: may this URL be saved as a webhook destination?
// NOT sufficient alone. DNS can change later, so delivery must re-check the address it connects to.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export class UnsafeDestinationError extends Error {}

// IPv4: block everything that is not ordinary public internet.
const blockedV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, including cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved and broadcast
] as const) {
  blockedV4.addSubnet(network, prefix, "ipv4");
}

// IPv6: the opposite approach. Only global unicast is allowed, which already excludes loopback,
// private, link-local, multicast and IPv4-mapped addresses; then remove special blocks inside it.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const specialV6 = new BlockList();
for (const [network, prefix] of [
  ["2001::", 23], // protocol assignments, including Teredo
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4: embeds an IPv4 address
  ["3ffe::", 16], // retired test network
  ["3fff::", 20], // documentation
] as const) {
  specialV6.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blockedV4.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !specialV6.check(address, "ipv6");
  return false; // anything we cannot classify is refused
}

export type Resolver = (hostname: string) => Promise<string[]>;

const systemResolver: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true })).map((a) => a.address);

async function resolveWithTimeout(resolve: Resolver, hostname: string, ms: number) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  try {
    return await Promise.race([resolve(hostname), timeout]);
  } catch {
    throw new UnsafeDestinationError("Could not resolve the host name");
  } finally {
    clearTimeout(timer);
  }
}

export type DestinationOptions = {
  production: boolean;
  allowPrivate?: boolean; // local testing only
  resolve?: Resolver;
  timeoutMs?: number;
};

/** Returns the normalised URL, or throws UnsafeDestinationError. */
export async function checkDestination(raw: string, options: DestinationOptions): Promise<string> {
  const { production, allowPrivate = false, resolve = systemResolver, timeoutMs = 3000 } = options;
  if (raw.length > 2048) throw new UnsafeDestinationError("URL is too long");

  let url: URL;
  try {
    url = new URL(raw); // also rewrites forms like 2130706433 or 0x7f.1 into 127.0.0.1
  } catch {
    throw new UnsafeDestinationError("Not a valid URL");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !production)) {
    throw new UnsafeDestinationError(production ? "URL must use https" : "URL must use http or https");
  }
  if (url.username || url.password) {
    throw new UnsafeDestinationError("URL must not contain a username or password");
  }
  if (allowPrivate && !production) return url.href;

  const host = url.hostname.replace(/^\[|\]$/g, ""); // IPv6 literals come wrapped in brackets
  const addresses = isIP(host) ? [host] : await resolveWithTimeout(resolve, host, timeoutMs);
  // Every address must be public: the connection could use any one of them.
  if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
    // The message does not say what the name resolved to: that would reveal internal DNS.
    throw new UnsafeDestinationError("URL points to a private or reserved address");
  }
  return url.href;
}
