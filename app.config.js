export default ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    usesCleartextTraffic: process.env.APP_ENV === 'debug' || String(process.env.EXPO_PUBLIC_API_BASE_URL || '').startsWith('http://'),
  },
  plugins: [
    ...(config.plugins ?? []),
    'expo-sqlite',
    'expo-file-system',
    'expo-sharing',
    [
      'expo-build-properties',
      {
        android: {
          extraProguardRules: '-keep class * extends androidx.room.RoomDatabase { <init>(); }\n-keep class * extends androidx.work.InputMerger { <init>(); }',
        },
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'teamSFM uses your location to record field activity and show authorized managers your latest work location.',
        locationAlwaysAndWhenInUsePermission: 'teamSFM uses your location during working hours to record field activity and show authorized managers your latest work location.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY,
      },
    ],
  ],
});
