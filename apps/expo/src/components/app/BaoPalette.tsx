import { Platform } from "react-native";

// Tint the entire animated group so independent props follow the same palette.
export const baoTint = Platform.select({
  web: { filter: "url(#bao-cobalt)" },
  android: { filter: "hue-rotate(57deg)" },
  default: {},
});

export function BaoPalette() {
  if (Platform.OS !== "web") return null;
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: "absolute" }}
    >
      <defs>
        <filter id="bao-cobalt" colorInterpolationFilters="sRGB">
          {/* Keep the gold props, blush and cream bun. Only the original
              green ink, highlights and scenery get the cobalt treatment. */}
          <feColorMatrix
            in="SourceGraphic"
            result="greens"
            values="
            0 0 0 0 0
            0 0 0 0 0
            0 0 0 0 0
            -10 10 0 0 0"
          />
          <feColorMatrix
            in="SourceGraphic"
            result="cobalt"
            values="
            .84 .16 0 0 0
            .31 .69 0 0 0
            -.63 .63 1 0 0
            0 0 0 1 0"
          />
          <feComposite in="cobalt" in2="greens" operator="in" result="tint" />
          <feComposite
            in="SourceGraphic"
            in2="greens"
            operator="out"
            result="original"
          />
          <feComposite
            in="tint"
            in2="original"
            operator="arithmetic"
            k2="1"
            k3="1"
          />
        </filter>
      </defs>
    </svg>
  );
}
