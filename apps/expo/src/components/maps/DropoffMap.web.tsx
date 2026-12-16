import {
  Circle,
  CircleMarker,
  MapContainer,
  TileLayer,
  useMapEvents,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

import { campus } from "@acme/api/delivery-eligibility";

import type { MapCoordinate } from "./types";
import { useAppTheme } from "~/providers/AppearanceProvider";

function Pick({ onPick }: { onPick: (point: MapCoordinate) => void }) {
  useMapEvents({
    click: ({ latlng }) =>
      onPick({ latitude: latlng.lat, longitude: latlng.lng }),
  });
  return null;
}
export function DropoffMap({
  point,
  onPick,
}: {
  point: MapCoordinate | null;
  onPick: (point: MapCoordinate) => void;
}) {
  const { colors } = useAppTheme();
  const center: [number, number] = [campus.latitude, campus.longitude];
  return (
    <MapContainer
      center={center}
      zoom={15}
      style={{ height: 320, width: "100%", borderRadius: 16, zIndex: 0 }}
    >
      <TileLayer
        attribution="&copy; OpenStreetMap contributors &copy; CARTO"
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      />
      <Circle
        center={center}
        radius={campus.radiusMetres}
        pathOptions={{ color: colors.primary, fillOpacity: 0.08 }}
      />
      {point && (
        <CircleMarker
          center={[point.latitude, point.longitude]}
          radius={8}
          pathOptions={{ color: colors.primary, fillOpacity: 1 }}
        />
      )}
      <Pick onPick={onPick} />
    </MapContainer>
  );
}
