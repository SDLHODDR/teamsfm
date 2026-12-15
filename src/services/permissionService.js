export async function requestForegroundLocationPermission() {
  // A native rebuild is required after adding expo-location. Keep login usable
  // when an older development binary is still installed on the device.
  try {
    const Location = require('expo-location');
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted || current.canAskAgain === false) return current;
    return Location.requestForegroundPermissionsAsync();
  } catch {
    return { granted: false, canAskAgain: true, unavailable: true };
  }
}

export async function requestTrackingPermissions() {
  try {
    const Location = require('expo-location');
    const foreground = await requestForegroundLocationPermission();
    if (!foreground.granted || !Location.requestBackgroundPermissionsAsync) return foreground;
    const background = await Location.getBackgroundPermissionsAsync();
    if (background.granted || background.canAskAgain === false) return { ...foreground, backgroundGranted: background.granted };
    const requested = await Location.requestBackgroundPermissionsAsync();
    return { ...foreground, backgroundGranted: requested.granted };
  } catch {
    return { granted: false, backgroundGranted: false, canAskAgain: true, unavailable: true };
  }
}
