import { FiveDimWeights } from "../types/hr";

export function maskPhone(phone: string): string {
  if (!phone || phone.length < 7) return "***";
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  const prefix = user.slice(0, Math.min(2, user.length));
  return `${prefix}***@${domain}`;
}

export function maskSalary(value: number | string): string {
  if (typeof value === "number") {
    return "¥ **,*** / 月（受权限保护）";
  }
  return "**k - **k（受权限保护）";
}

export function calculateWeightedScore(
  dimensions: FiveDimWeights,
  weights: FiveDimWeights
): number {
  const raw =
    (dimensions.skill / 5) * weights.skill +
    (dimensions.experience / 5) * weights.experience +
    (dimensions.education / 5) * weights.education +
    (dimensions.portfolioPerformance / 5) * weights.portfolioPerformance +
    (dimensions.industry / 5) * weights.industry;
  return Math.round(raw);
}

export function getMatchLevelFromScore(
  score: number
): "高匹配" | "中高匹配" | "中匹配" | "低匹配" {
  if (score >= 85) return "高匹配";
  if (score >= 70) return "中高匹配";
  if (score >= 55) return "中匹配";
  return "低匹配";
}

export function formatNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
