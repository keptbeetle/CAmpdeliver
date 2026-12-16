export const layout = {
  storefront: 1200,
  detail: 760,
  gutter: 18,
} as const;

export function isShortLandscape(width: number, height: number) {
  return width >= 560 && height < 480;
}

export const palette = {
  background: "#EDF7FF",
  surface: "#FFFFFF",
  soft: "#DDEFFF",
  hero: "#CFEAFF",
  sky: "#DDF2FF",
  ground: "#F9FCFF",
  midnight: "#142F60",
  iris: "#FFF1BD",
  ice: "#CFEAFF",
  highlight: "#FFDA4A",
  heroAccent: "#ADD5F5",
  line: "#C9E1F4",
  inputBorder: "#7191B0",
  ink: "#162F56",
  muted: "#455F7C",
  primary: "#2357AD",
  action: "#2459B6",
  onAction: "#FFFFFF",
  onActionMuted: "#ECF6FF",
  currentStep: "#FFDF64",
  selected: "#CDE6FC",
  cloud: "#FFFFFF",
  haze: "#EAF8FF",
  horizon: "#94C9F7",
} as const;

export const colors = {
  bg: palette.background,
  bgElevated: "#F8FCFF",
  panel: palette.surface,
  panelStrong: palette.soft,
  surfaceTint: palette.selected,
  border: palette.line,
  borderStrong: palette.inputBorder,
  text: palette.ink,
  muted: palette.muted,
  faint: palette.muted,
  primary: palette.primary,
  action: palette.action,
  onActionMuted: palette.onActionMuted,
  night: palette.midnight,
  accentAction: palette.primary,
  dangerAction: "#A72D39",
  primaryStrong: palette.midnight,
  highlight: palette.highlight,
  notification: palette.primary,
  primarySoft: palette.soft,
  accent: palette.primary,
  accentSoft: palette.soft,
  success: palette.primary,
  successSoft: palette.soft,
  caution: "#795710",
  cautionSoft: "#FFF8D8",
  warning: "#945016",
  warningSoft: "#FFF0DF",
  danger: "#A72D39",
  dangerSoft: "#FDE9EC",
  white: palette.surface,
  overlay: "rgba(13, 40, 79, 0.50)",
  shadow: palette.ink,
} as const;

const darkPalette = {
  ...palette,
  background: "#091A30",
  surface: "#112B49",
  soft: "#1C3C61",
  hero: "#183E68",
  sky: "#153656",
  ground: "#102640",
  iris: "#55421F",
  ice: "#224C74",
  heroAccent: "#315D86",
  line: "#2B496B",
  inputBorder: "#769CBF",
  ink: "#F1F8FF",
  muted: "#B3CCE6",
  primary: "#95CDFF",
  action: "#275EB8",
  selected: "#294D76",
  currentStep: "#634C1D",
  cloud: "#36618B",
  haze: "#1D476F",
  horizon: "#285486",
};

const darkColors = {
  ...colors,
  bg: darkPalette.background,
  bgElevated: "#0E233C",
  panel: darkPalette.surface,
  panelStrong: darkPalette.soft,
  surfaceTint: darkPalette.selected,
  border: darkPalette.line,
  borderStrong: darkPalette.inputBorder,
  text: darkPalette.ink,
  muted: darkPalette.muted,
  faint: darkPalette.muted,
  primary: darkPalette.primary,
  primaryStrong: darkPalette.ink,
  action: darkPalette.action,
  accentAction: darkPalette.action,
  notification: darkPalette.action,
  primarySoft: darkPalette.soft,
  accent: darkPalette.primary,
  accentSoft: darkPalette.soft,
  success: darkPalette.primary,
  successSoft: darkPalette.soft,
  caution: "#FFE38D",
  cautionSoft: "#40341F",
  warning: "#FFC686",
  warningSoft: "#412C24",
  danger: "#FFA7B2",
  dangerSoft: "#462437",
  overlay: "rgba(2, 12, 28, 0.76)",
  shadow: "#030F22",
};

export const themes = {
  light: { palette, colors },
  dark: { palette: darkPalette, colors: darkColors },
};
export type AppTheme = (typeof themes)[keyof typeof themes];

export const fillPhoto = {
  height: "100%",
  left: 0,
  position: "absolute",
  top: 0,
  width: "100%",
} as const;

export const radius = {
  sm: 12,
  md: 18,
  lg: 22,
  xl: 26,
  circle: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const shadow = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 7 },
  shadowOpacity: 0.05,
  shadowRadius: 9,
  elevation: 1,
} as const;

export function formatCurrency(paise = 0) {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function shortId(id?: string) {
  return id ? id.slice(0, 8).toUpperCase() : "ORDER";
}

export const ACTIVE_ORDER_STATUSES = [
  "BROADCASTED",
  "ACCEPTED",
  "ITEM_AVAILABLE",
  "PURCHASED",
  "ON_THE_WAY",
  "NEAR_YOU",
  "PAYMENT_DUE",
];

export const statusLabels: Record<string, string> = {
  BROADCASTED: "Finding a deliverer",
  ACCEPTED: "Deliverer accepted",
  ITEM_AVAILABLE: "Items available",
  PURCHASED: "Purchased at canteen",
  ON_THE_WAY: "On the way",
  NEAR_YOU: "Near you",
  PAYMENT_DUE: "Payment due at delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  FAILED: "Needs admin review",
  PREPARING: "Legacy preparing",
  COMPLETED: "Legacy completed",
};

export const statusProgress: Record<string, number> = {
  BROADCASTED: 12,
  ACCEPTED: 26,
  ITEM_AVAILABLE: 42,
  PURCHASED: 60,
  ON_THE_WAY: 78,
  NEAR_YOU: 90,
  PAYMENT_DUE: 96,
  DELIVERED: 100,
  CANCELLED: 100,
  FAILED: 100,
  PREPARING: 50,
  COMPLETED: 100,
};

export function statusTone(status: string, colors: AppTheme["colors"]) {
  if (["DELIVERED", "COMPLETED"].includes(status)) {
    return {
      backgroundColor: colors.successSoft,
      borderColor: colors.primary,
      color: colors.success,
    };
  }
  if (status === "PAYMENT_DUE") {
    return {
      backgroundColor: colors.warningSoft,
      borderColor: "#FAD8B8",
      color: colors.warning,
    };
  }
  if (status === "CANCELLED") {
    return {
      backgroundColor: colors.dangerSoft,
      borderColor: "#E9A8AF",
      color: colors.danger,
    };
  }
  if (["ON_THE_WAY", "NEAR_YOU"].includes(status)) {
    return {
      backgroundColor: colors.accentSoft,
      borderColor: colors.border,
      color: colors.accent,
    };
  }
  return {
    backgroundColor: colors.primarySoft,
    borderColor: colors.border,
    color: colors.primaryStrong,
  };
}
