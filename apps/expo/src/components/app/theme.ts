export const layout = {
  storefront: 1200,
  detail: 760,
  gutter: 18,
} as const;

export function isShortLandscape(width: number, height: number) {
  return width >= 560 && height < 480;
}

export const palette = {
  background: "#ECECFF",
  surface: "#FFFFFF",
  soft: "#E1E1FC",
  hero: "#DCDDFE",
  sky: "#E6E5FF",
  ground: "#F8F8FF",
  midnight: "#191941",
  indigo: "#2B2B61",
  violet: "#4A3BBC",
  iris: "#DDD8FF",
  ice: "#DAE6FF",
  highlight: "#B7B2FF",
  lilac: "#A49EFF",
  glow: "#8176F8",
  heroAccent: "#C5C4F2",
  line: "#CFCFEA",
  inputBorder: "#717297",
  ink: "#19193C",
  muted: "#505176",
  primary: "#5042C8",
  action: "#5042C8",
  onAction: "#FFFFFF",
  onActionMuted: "#E8E6FF",
  currentStep: "#B7B2FF",
  selected: "#D6D5FF",
} as const;

export const colors = {
  bg: palette.background,
  bgElevated: "#F9F9FF",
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
  accentAction: palette.violet,
  dangerAction: "#A72D39",
  primaryStrong: palette.midnight,
  highlight: palette.highlight,
  notification: palette.violet,
  primarySoft: palette.soft,
  accent: palette.violet,
  accentSoft: palette.iris,
  success: palette.primary,
  successSoft: palette.soft,
  caution: "#795710",
  cautionSoft: "#FFF8D8",
  warning: "#945016",
  warningSoft: "#FFF0DF",
  danger: "#A72D39",
  dangerSoft: "#FDE9EC",
  white: palette.surface,
  overlay: "rgba(14, 14, 48, 0.56)",
  shadow: palette.ink,
} as const;

const darkPalette = {
  ...palette,
  background: "#101025",
  surface: "#20203E",
  soft: "#2A294E",
  hero: "#322E5D",
  sky: "#242349",
  ground: "#1C1C37",
  violet: "#C3BCFF",
  iris: "#362F63",
  ice: "#293458",
  heroAccent: "#464572",
  line: "#3A3A5E",
  inputBorder: "#8585AB",
  ink: "#F6F5FF",
  muted: "#BDBDDB",
  primary: "#B4ADFF",
  action: "#594AD1",
  selected: "#393661",
  currentStep: "#393167",
};

const darkColors = {
  ...colors,
  bg: darkPalette.background,
  bgElevated: "#191931",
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
  accent: darkPalette.violet,
  accentSoft: darkPalette.iris,
  success: darkPalette.primary,
  successSoft: darkPalette.soft,
  caution: "#FFE38D",
  cautionSoft: "#40341F",
  warning: "#FFC686",
  warningSoft: "#412C24",
  danger: "#FFA7B2",
  dangerSoft: "#462437",
  overlay: "rgba(3, 3, 17, 0.76)",
  shadow: "#060615",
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
  sm: 6,
  md: 10,
  square: 16,
  lg: 12,
  xl: 16,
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
