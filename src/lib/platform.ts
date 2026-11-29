// Where the app runs: a browser (web / installed PWA) or inside the native iOS / Android shell (Capacitor).
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'web' | 'ios' | 'android'
/** Public web address of the app: large static files (NFT images) and email links point here, not into the app bundle. */
export const WEB_URL = 'https://busrasuhaydar.github.io/su-magical-journal3/';
/** Base for big static assets that are not bundled in the native app. */
export const assetBase = isNative ? WEB_URL : import.meta.env.BASE_URL;
