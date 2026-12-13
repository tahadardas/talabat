import { describe, expect, it } from "vitest";
import type { NetworkInterfaceInfo } from "node:os";
import { getBroadcastAddresses } from "./lanDiscovery";

type InterfaceMap = NodeJS.Dict<NetworkInterfaceInfo[]>;

function iface(address: string, netmask: string, overrides: Partial<NetworkInterfaceInfo> = {}): NetworkInterfaceInfo {
  return {
    address,
    netmask,
    family: "IPv4",
    mac: "00:00:00:00:00:00",
    internal: false,
    cidr: `${address}/24`,
    ...overrides
  } as NetworkInterfaceInfo;
}

describe("LAN discovery broadcast targets", () => {
  it("always includes the limited broadcast address", () => {
    expect(getBroadcastAddresses({} as InterfaceMap)).toContain("255.255.255.255");
  });

  it("derives the subnet broadcast for IPv4 adapters", () => {
    const targets = getBroadcastAddresses({
      ethernet: [iface("192.168.4.127", "255.255.255.0")]
    } as InterfaceMap);
    expect(targets).toContain("192.168.4.255");
  });

  it("ignores loopback and IPv6 adapters", () => {
    const targets = getBroadcastAddresses({
      loopback: [iface("127.0.0.1", "255.0.0.0", { internal: true })],
      ipv6: [iface("fe80::1", "ffff:ffff:ffff:ffff::", { family: "IPv6" })]
    } as InterfaceMap);
    expect(targets).toEqual(["255.255.255.255"]);
  });

  it("deduplicates repeated subnets", () => {
    const targets = getBroadcastAddresses({
      first: [iface("10.0.0.10", "255.255.255.0")],
      second: [iface("10.0.0.20", "255.255.255.0")]
    } as InterfaceMap);
    expect(targets.filter((target) => target === "10.0.0.255")).toHaveLength(1);
  });
});
