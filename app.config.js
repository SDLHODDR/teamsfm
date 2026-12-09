export default ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    usesCleartextTraffic: false,
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Allow teamSFM to use your location while you are using the app.',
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
