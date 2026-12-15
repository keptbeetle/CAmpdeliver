import { campusCoverage } from "@acme/api/delivery-eligibility";

import type {
  AppCoordinates,
  LocationService,
} from "~/platform/location.types";

export type LocationIssue = "denied" | "unavailable" | "uncertain" | "outside";

type CampusResult =
  | { status: "inside"; point: AppCoordinates }
  | { status: LocationIssue };

export async function checkCampusLocation(
  service: Pick<
    LocationService,
    "requestForegroundPermission" | "getCurrentPosition"
  >,
  signal?: AbortSignal,
): Promise<CampusResult> {
  try {
    if (!(await service.requestForegroundPermission()))
      return { status: "denied" };
    if (signal?.aborted) return { status: "unavailable" };

    const { latitude, longitude, accuracy } = await service.getCurrentPosition({
      highAccuracy: true,
      requireFreshFix: true,
      signal,
    });
    if (accuracy == null) return { status: "uncertain" };
    const status = campusCoverage(latitude, longitude, accuracy);
    return status === "inside"
      ? { status, point: { latitude, longitude } }
      : { status };
  } catch (error) {
    return {
      status:
        error instanceof Error && error.name === "NotAllowedError"
          ? "denied"
          : "unavailable",
    };
  }
}
