import type { ComponentPropsWithRef } from "react";
import type { StyleProp, TextStyle } from "react-native";
import {
  TextInput as NativeInput,
  Text as NativeText,
  StyleSheet,
} from "react-native";
import { isLoaded } from "expo-font";

import JakartaRegular from "../../../assets/fonts/PlusJakartaSans_400Regular.ttf";
import JakartaMedium from "../../../assets/fonts/PlusJakartaSans_500Medium.ttf";
import JakartaSemiBold from "../../../assets/fonts/PlusJakartaSans_600SemiBold.ttf";
import JakartaBold from "../../../assets/fonts/PlusJakartaSans_700Bold.ttf";
import JakartaExtraBold from "../../../assets/fonts/PlusJakartaSans_800ExtraBold.ttf";

export const fonts = {
  JakartaRegular,
  JakartaMedium,
  JakartaSemiBold,
  JakartaBold,
  JakartaExtraBold,
};

// Expo registers each static weight as a separate family on both platforms.
// Reset the requested weight so Android doesn't synthesize a second bold.
export function fontStyle(style: StyleProp<TextStyle>): TextStyle | undefined {
  const resolved = StyleSheet.flatten([style]);
  if (resolved.fontFamily) return;
  const weight =
    resolved.fontWeight === "bold" ? 700 : Number(resolved.fontWeight);
  const family =
    weight >= 800
      ? "JakartaExtraBold"
      : weight >= 700
        ? "JakartaBold"
        : weight >= 600
          ? "JakartaSemiBold"
          : weight >= 500
            ? "JakartaMedium"
            : "JakartaRegular";
  if (isLoaded(family)) return { fontFamily: family, fontWeight: "normal" };
}
export function Text({
  style,
  ...props
}: ComponentPropsWithRef<typeof NativeText>) {
  return <NativeText {...props} style={[style, fontStyle(style)]} />;
}
export function TextInput({
  style,
  ...props
}: ComponentPropsWithRef<typeof NativeInput>) {
  return <NativeInput {...props} style={[style, fontStyle(style)]} />;
}
