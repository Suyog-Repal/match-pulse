import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useSettings } from '../state/settings';

export const TENSE_AT = 70;
/** Tension must fall back below this before the same match can alert again. */
const REARM_BELOW = 60;
const CHANNEL = 'tension';
/** Set once our Android channel exists; until then alerts go to the default channel. */
let channelReady = false;

/** expo-notifications supports Android and iOS only; on web the in-app banners do the job. */
export const notificationsSupported = Platform.OS === 'android' || Platform.OS === 'ios';

if (notificationsSupported) {
  // Show alerts while the app is open too: the fan asked for them.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false, // no sound by default
      shouldSetBadge: false,
    }),
  });
}

/** Asks once; returns whether local notifications may be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  if (Platform.OS === 'android') {
    // Our own channel lets the fan tune these alerts in system settings. Expo Go on recent Android can
    // reject the call while reading the channel back; alerts then use the default channel, so carry on.
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Tension alerts',
        importance: AndroidImportance.HIGH,
      });
      channelReady = true;
    } catch (error) {
      console.warn('Could not create the tension alerts channel', error);
    }
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Per-match crossing state for this app session: armed until it fires, re-armed once things calm down. */
const armed = new Map<string, boolean>();

/** True exactly when tension rises through 70 for a match that was below it. */
export function crossedIntoTense(matchId: string, tension: number): boolean {
  const wasArmed = armed.get(matchId);
  if (wasArmed === undefined) {
    // First reading: if it is already tense the fan can see that; wait for the next rise.
    armed.set(matchId, tension < TENSE_AT);
    return false;
  }
  if (tension >= TENSE_AT && wasArmed) {
    armed.set(matchId, false);
    return true;
  }
  if (tension < REARM_BELOW) armed.set(matchId, true);
  return false;
}

/**
 * Sends a local notification when a watched match crosses 70. Several screens may report the same match
 * (Home's list and the open match); the shared crossing state makes sure it fires once.
 */
export function useTenseAlert(matchId: string, tension: number | undefined, title: string, body: string) {
  const watching = useSettings((s) => s.alerts && s.watched.includes(matchId));
  useEffect(() => {
    if (!watching || tension === undefined || !notificationsSupported) return;
    if (!crossedIntoTense(matchId, tension)) return;
    void Notifications.scheduleNotificationAsync({
      content: { title, body, data: { matchId } },
      trigger: Platform.OS === 'android' && channelReady ? { channelId: CHANNEL } : null,
    });
  }, [watching, matchId, tension, title, body]);
}
