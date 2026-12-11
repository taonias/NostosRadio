import type { ConfigContext, ExpoConfig } from 'expo/config';

// Every value below can be overridden per build profile in eas.json ("env") or a local .env file.
const env = process.env;
const projectId = env.EAS_PROJECT_ID;
const bundleId = env.APP_BUNDLE_ID ?? 'gr.nostosradio.app';
const googleIosClientId = env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
// Firebase config for Android push (FCM v1). Set to a local path or an EAS "file" environment variable.
const googleServicesFile = env.GOOGLE_SERVICES_JSON || undefined;

const reversedClientId = (clientId: string) => clientId.split('.').reverse().join('.');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: env.APP_NAME ?? 'Nostos 100.6',
  slug: env.EAS_PROJECT_SLUG ?? 'nostos-radio',
  owner: env.EAS_OWNER || undefined,
  version: '1.0.0',
  scheme: 'nostos',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#1F2124',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: bundleId,
    buildNumber: '1',
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      UIBackgroundModes: ['audio'],
      LSApplicationQueriesSchemes: ['spotify', 'youtube', 'instagram'],
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
      ],
    },
  },
  android: {
    package: bundleId,
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-icon-monochrome.png',
      backgroundColor: '#1F2124',
    },
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
    googleServicesFile,
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: true }],
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 180, resizeMode: 'contain', backgroundColor: '#1F2124' },
    ],
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#ED2227', defaultChannel: 'default' }],
    'expo-apple-authentication',
    'expo-secure-store',
    'expo-localization',
    'expo-font',
    'expo-image',
    'expo-web-browser',
    ...(googleIosClientId
      ? ([['@react-native-google-signin/google-signin', { iosUrlScheme: reversedClientId(googleIosClientId) }]] as const)
      : []),
  ] as ExpoConfig['plugins'],
  experiments: { typedRoutes: true },
  runtimeVersion: { policy: 'appVersion' },
  updates: projectId ? { url: `https://u.expo.dev/${projectId}` } : { enabled: false },
  extra: {
    eas: projectId ? { projectId } : undefined,
    googleSignIn: Boolean(googleIosClientId || env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
  },
});
