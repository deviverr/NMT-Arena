import { useColorScheme } from "react-native";

/** Same semantic tokens as the website (apps/web/app/globals.css). */
export const palette = {
  light: {
    bg: "#F6FAF7",
    card: "#FFFFFF",
    inset: "#F0F7F2",
    elevated: "#FFFFFF",
    fg: "#0F172A",
    muted: "#475569",
    subtle: "#64748B",
    line: "#D4EDDA",
    lineStrong: "#A8D5B5",
    accent: "#157A3F",
    accentSoft: "#DCF1E3",
    accentSoftFg: "#0F6033",
    coin: "#B45309",
    coinSoft: "#FEF3C7",
    danger: "#DC2626",
    dangerSoft: "#FEF2F2",
    brand: "#1B8A4C",
    brandDark: "#0F6033",
    onBrand: "#FFFFFF",
    amber: "#D97706",
    amberSoft: "#FEF3C7",
    violet: "#7C3AED",
    sky: "#0284C7"
  },
  dark: {
    bg: "#0E1512",
    card: "#14201A",
    inset: "#101914",
    elevated: "#1A2821",
    fg: "#ECFDF3",
    muted: "#C0D6C8",
    subtle: "#8DAA98",
    line: "#203C2C",
    lineStrong: "#0F6033",
    accent: "#6DBF8A",
    accentSoft: "#103421",
    accentSoftFg: "#D4EDDA",
    coin: "#FCD34D",
    coinSoft: "#3A2408",
    danger: "#F87171",
    dangerSoft: "#451414",
    brand: "#1B8A4C",
    brandDark: "#0A4826",
    onBrand: "#FFFFFF",
    amber: "#FCD34D",
    amberSoft: "#3A2408",
    violet: "#A78BFA",
    sky: "#7DD3FC"
  }
} as const;

export type Colors = { [K in keyof typeof palette.light]: string };

export function useColors(): Colors {
  return useColorScheme() === "dark" ? palette.dark : palette.light;
}

export const radius = { sm: 12, md: 16, lg: 24 } as const;
