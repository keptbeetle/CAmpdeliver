export interface AppCoordinates {
  latitude: number;
  longitude: number;
}

export interface LocationSubscription {
  remove(): void;
}

export interface WatchLocationOptions {
  timeInterval?: number;
  distanceInterval?: number;
  highAccuracy?: boolean;
}

export interface LocationService {
  requestForegroundPermission(): Promise<boolean>;
  hasForegroundPermission(): Promise<boolean>;
  getCurrentPosition(options?: {
    highAccuracy?: boolean;
    requireFreshFix?: boolean;
    signal?: AbortSignal;
  }): Promise<AppCoordinates & { accuracy?: number | null }>;
  watchPosition(
    options: WatchLocationOptions,
    callback: (coordinates: AppCoordinates) => void,
  ): Promise<LocationSubscription>;
}
