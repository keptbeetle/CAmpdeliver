import { Platform } from "react-native";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";

import { checkNearbyQuestAlerts } from "./quest-alerts.native";
import { getQuestLocation } from "./quest-location.native";

const TASK = "CAMPDELIVER_QUEST_ENTRY_V1";
const CONFIG_KEY = "campdeliver.quest-geofences.v1";

interface GeofenceConfiguration {
  userId: string;
  regions: (Location.LocationRegion & { identifier: string })[];
}

interface EntryEvent {
  eventType: Location.GeofencingEventType;
  region: Location.LocationRegion;
}

if (Platform.OS === "android" && !TaskManager.isTaskDefined(TASK)) {
  TaskManager.defineTask<EntryEvent>(TASK, async ({ data, error }) => {
    if (error || data.eventType !== Location.GeofencingEventType.Enter) return;
    try {
      const raw = await SecureStore.getItemAsync(CONFIG_KEY);
      if (!raw) return;
      const config = JSON.parse(raw) as GeofenceConfiguration;
      const canteenId = data.region.identifier;
      if (!config.regions.some((r) => r.identifier === canteenId)) return;
      const location = await getQuestLocation();
      await checkNearbyQuestAlerts(location.coords, {
        userId: config.userId,
        canteenId,
      });
    } catch (taskError) {
      console.warn("Quest entry alert check failed:", taskError);
    }
  });
}

let configurationQueue: Promise<unknown> = Promise.resolve();

export function syncQuestGeofences(config: GeofenceConfiguration | null) {
  const sync = configurationQueue.then(async () => {
    if (Platform.OS !== "android") return;
    const permission = await Location.getBackgroundPermissionsAsync();
    if (
      !config?.regions.length ||
      permission.status !== Location.PermissionStatus.GRANTED
    ) {
      await SecureStore.deleteItemAsync(CONFIG_KEY);
      if (await Location.hasStartedGeofencingAsync(TASK)) {
        await Location.stopGeofencingAsync(TASK);
      }
      return;
    }
    await SecureStore.setItemAsync(CONFIG_KEY, JSON.stringify(config));
    await Location.startGeofencingAsync(TASK, config.regions);
  });
  configurationQueue = sync.catch(() => undefined);
  return sync;
}
