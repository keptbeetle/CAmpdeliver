import { Platform } from "react-native";

// Tint the entire animated group so independent props follow the same palette.
export const baoTint = Platform.select({
  web: { filter: "url(#bao-indigo)" },
  android: { filter: "hue-rotate(86deg)" },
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
        <filter id="bao-indigo" colorInterpolationFilters="sRGB">
          {/* Keep the gold props, blush and cream bun. Only the original
              green ink, highlights and scenery get the indigo treatment. */}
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
            result="indigo"
            values="
            .51 .49 0 0 0
            .68 .32 0 0 0
            -.71 .71 1 0 0
            0 0 0 1 0"
          />
          <feComposite in="indigo" in2="greens" operator="in" result="tint" />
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
