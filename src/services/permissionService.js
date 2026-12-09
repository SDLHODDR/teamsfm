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
