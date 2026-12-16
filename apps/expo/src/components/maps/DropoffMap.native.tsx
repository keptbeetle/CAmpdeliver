import { campus } from "@acme/api/delivery-eligibility";

import type { MapCoordinate } from "./types";
import { AdminLocationPicker } from "./AdminLocationPicker";

export function DropoffMap({
  point,
  onPick,
}: {
  point: MapCoordinate | null;
  onPick: (point: MapCoordinate) => void;
}) {
  return (
    <AdminLocationPicker
      kind="dropoff"
      hidePin={!point}
      latitude={point?.latitude ?? campus.latitude}
      longitude={point?.longitude ?? campus.longitude}
      radiusMeters={campus.radiusMetres}
      onLocationChange={(latitude, longitude) =>
        onPick({ latitude, longitude })
      }
    />
  );
}
