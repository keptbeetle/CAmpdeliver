# Expo SDK 54 Android background-task backports

These patches are pinned through `pnpm-workspace.yaml` and `pnpm-lock.yaml`.
They are needed for the closed-UI quest-alert acceptance tests on Android 16.
Remove them only after upgrading to compatible Expo packages that contain the
same fixes and rerunning the native suite.

The app's `expo.autolinking.android.buildFromSource` also selects the patched
modules and TaskService's `unimodules-app-loader` dependency. SDK 54 otherwise
links prebuilt Android archives and silently bypasses the patched Java/Kotlin.
Native acceptance requires the corresponding source compilation tasks to run.

`expo-task-manager@14.0.9.patch` backports these upstream changes:

- [Job scheduling, #41688](https://github.com/expo/expo/pull/41688):
  preserve pending batches instead of repeatedly cancelling/rescheduling them;
  use the Android version's appropriate scheduling priority and bound merging
  near the system job limit. Also restore nullable JSON task options correctly.
- [Application-context lifetime, #49498](https://github.com/expo/expo/pull/49498):
  avoid a collected React context returning null task preferences.
- [Background JavaScript timer lifetime, #43821](https://github.com/expo/expo/pull/43821):
  keep React Native headless work active while Expo events are pending and track
  concurrent events in the existing queue.
- [Headless-manager lifetime, #47958](https://github.com/expo/expo/pull/47958):
  retain the manager until its context is destroyed, allowing later callbacks
  after closing or reopening the app.
- [Task callback release, #47844](https://github.com/expo/expo/pull/47844):
  remove completed callbacks instead of retaining a service graph for every fix.

For React Native 0.81, the JavaScript headless keeper intentionally returns a
pending Promise. React Native automatically finishes resolved headless tasks;
returning an immediately resolved no-op would pause timers before the Expo
executor finished. Native TaskService finishes the keeper when its last event
completes. The source and published build entry point both include this change.
`quest-headless-lifetime.test.mjs` verifies that registration against the actually
installed package. Android compilation and emulator callbacks verify integration.

`expo-notifications@0.32.17.patch` backports
[notification-tap recovery, #43245](https://github.com/expo/expo/pull/43245).
Default taps open the foreground application without racing a second headless
instance. Background consumers retain strong ownership until unregistering.
The SDK 54 token-listener WeakReference import is retained.
