import { describe, expect, it } from "vitest";
import { checkDestination, isPublicAddress, UnsafeDestinationError } from "../src/lib/destination.js";

const publicDns = async () => ["93.184.216.34"];
const check = (url: string, extra: object = {}) =>
  checkDestination(url, { production: false, resolve: publicDns, ...extra });
const refused = (url: string, extra: object = {}) =>
  expect(check(url, extra)).rejects.toBeInstanceOf(UnsafeDestinationError);

describe("isPublicAddress", () => {
  it.each(["93.184.216.34", "8.8.8.8", "172.15.255.255", "172.32.0.1", "2606:4700:4700::1111"])(
    "allows public %s",
    (ip) => expect(isPublicAddress(ip)).toBe(true),
  );
  it.each([
    "127.0.0.1", "127.255.255.254", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255",
    "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fc00::1", "fd00:ec2::254", "fe80::1", "ff02::1", "::ffff:127.0.0.1",
    "::ffff:93.184.216.34", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1", "not-an-ip",
  ])("refuses %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe("checkDestination", () => {
  it("accepts a public URL and normalises it", async () => {
    expect(await check("https://Example.COM/hooks?a=1")).toBe("https://example.com/hooks?a=1");
  });

  it.each([
    "http://127.0.0.1", "http://127.1", "http://2130706433", "http://0x7f000001", "http://017700000001",
    "http://[::1]", "http://[::ffff:127.0.0.1]", "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5:6379", "http://0.0.0.0",
  ])("refuses the address literal %s", (url) => refused(url));

  it.each(["ftp://example.com", "file:///etc/passwd", "gopher://example.com", "javascript:alert(1)", "nonsense"])(
    "refuses the scheme or format of %s",
    (url) => refused(url),
  );

  it("refuses credentials in the URL", () => refused("https://user:pass@example.com"));
  it("refuses an over-long URL", () => refused(`https://example.com/${"a".repeat(2050)}`));
  it("requires https in production", () => refused("http://example.com", { production: true }));

  it("refuses a name that resolves to a private address", () =>
    refused("https://sneaky.example", { resolve: async () => ["10.0.0.7"] }));
  it("refuses if any one of several addresses is private", () =>
    refused("https://mixed.example", { resolve: async () => ["93.184.216.34", "127.0.0.1"] }));
  it("refuses a name with no address, a failing lookup and a hanging lookup", async () => {
    await refused("https://x.example", { resolve: async () => [] });
    await refused("https://x.example", { resolve: async () => Promise.reject(new Error("ENOTFOUND")) });
    await refused("https://x.example", { resolve: () => new Promise<string[]>(() => undefined), timeoutMs: 20 });
  });
  it("refuses localhost through the real system resolver", () =>
    expect(checkDestination("http://localhost:3000", { production: false })).rejects.toThrow(/private or reserved/));

  it("allows private targets only with the development switch, never in production", async () => {
    expect(await check("http://127.0.0.1:4000/hook", { allowPrivate: true })).toBe("http://127.0.0.1:4000/hook");
    await refused("https://127.0.0.1", { allowPrivate: true, production: true });
    await refused("file:///etc/passwd", { allowPrivate: true });
  });
});
