import { exec } from "node:child_process";
import { promisify } from "node:util";

const execAsync = promisify(exec);

export interface WindowsNetworkProfileInfo {
  isPrivate: boolean;
  profiles: Array<{
    interfaceAlias: string;
    category: "Public" | "Private" | "DomainAuthenticated" | "Unknown";
    rawCategory: number | string;
  }>;
  firewallConfigured: boolean;
  message: string;
}

/**
 * Checks the current Windows network connection profile (Public vs Private)
 * and verifies firewall rules for ReadyMixTalabat.
 */
export async function getWindowsNetworkStatus(): Promise<WindowsNetworkProfileInfo> {
  if (process.platform !== "win32") {
    return {
      isPrivate: true,
      profiles: [],
      firewallConfigured: true,
      message: "نظام التشغيل ليس Windows."
    };
  }

  try {
    const psCommand = `powershell -NoProfile -Command "Get-NetConnectionProfile | Select-Object InterfaceAlias, NetworkCategory | ConvertTo-Json -Compress"`;
    const { stdout } = await execAsync(psCommand, { timeout: 4000 });
    
    let rawProfiles: any[] = [];
    try {
      const parsed = JSON.parse(stdout.trim());
      rawProfiles = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      rawProfiles = [];
    }

    const profiles = rawProfiles.map((p) => {
      let category: "Public" | "Private" | "DomainAuthenticated" | "Unknown" = "Unknown";
      if (p.NetworkCategory === 1 || p.NetworkCategory === "Private") {
        category = "Private";
      } else if (p.NetworkCategory === 0 || p.NetworkCategory === "Public") {
        category = "Public";
      } else if (p.NetworkCategory === 2 || p.NetworkCategory === "DomainAuthenticated") {
        category = "DomainAuthenticated";
      }
      return {
        interfaceAlias: String(p.InterfaceAlias || "Network"),
        category,
        rawCategory: p.NetworkCategory
      };
    });

    const hasPublic = profiles.some((p) => p.category === "Public");
    const isPrivate = !hasPublic;

    // Check firewall rule
    let firewallConfigured = false;
    try {
      const { stdout: fwOut } = await execAsync(`netsh advfirewall firewall show rule name="ReadyMixTalabat-TCP"`, { timeout: 3000 });
      firewallConfigured = fwOut.includes("ReadyMixTalabat-TCP");
    } catch {
      firewallConfigured = false;
    }

    const message = isPrivate
      ? "الشبكة مضبوطة كشبكة خاصة (Private) وجاهزة للعمل الجماعي."
      : "تنبيه: الشبكة الحالية مصنفة في Windows كـ (شبكة عامة / Public)، مما قد يمنع الأجهزة الأخرى من الاتصال بالسيرفر.";

    return {
      isPrivate,
      profiles,
      firewallConfigured,
      message
    };
  } catch (error) {
    return {
      isPrivate: true,
      profiles: [],
      firewallConfigured: true,
      message: `تعذر فحص ملف الشبكة: ${(error as Error).message}`
    };
  }
}

/**
 * Attempts to switch active Windows network profiles to "Private" and register
 * firewall rules allowing inbound TCP port 3838 and UDP port 4000 on all profiles.
 */
export async function fixWindowsNetworkProfile(port = 3838): Promise<{ success: boolean; message: string; elevatedRequired?: boolean }> {
  if (process.platform !== "win32") {
    return { success: true, message: "نظام التشغيل ليس Windows." };
  }

  const script = `
    $ErrorActionPreference = 'SilentlyContinue';
    Set-NetConnectionProfile -NetworkCategory Private;
    netsh advfirewall firewall add rule name="ReadyMixTalabat-TCP" dir=in action=allow protocol=TCP localport=${port} profile=any;
    netsh advfirewall firewall add rule name="ReadyMixTalabat-UDP" dir=in action=allow protocol=UDP localport=4000 profile=any;
  `.replace(/\r?\n\s*/g, " ");

  try {
    // Try directly first
    await execAsync(`powershell -NoProfile -Command "${script}"`, { timeout: 5000 });
    const status = await getWindowsNetworkStatus();
    if (status.isPrivate) {
      return { success: true, message: "تم تحويل الشبكة إلى خاصة (Private) وضبط جدار الحماية بنجاح." };
    }
  } catch {
    // Fall through to elevated request
  }

  // Elevate via UAC if needed
  try {
    const elevatedScript = `Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -Command \"${script.replace(/"/g, '`"')}\"'`;
    await execAsync(`powershell -NoProfile -Command "${elevatedScript}"`, { timeout: 8000 });
    return {
      success: true,
      message: "تم طلب صلاحيات المسؤول من Windows لضبط الشبكة وجدار الحماية. يرجى الموافقة على نافذة UAC.",
      elevatedRequired: true
    };
  } catch (elevateErr) {
    return {
      success: false,
      message: `تعذر تشغيل ضبط الشبكة: ${(elevateErr as Error).message}`
    };
  }
}
