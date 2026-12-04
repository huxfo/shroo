import { Alert, Platform } from 'react-native';

/**
 * A short message for the person using Shroo when something they asked for
 * couldn't happen — a shop link that's gone, say. In the app that's a system
 * alert. The website has no system alert (`Alert.alert` does nothing there),
 * so the same message goes to the `Notice` bar mounted in the root layout —
 * otherwise a dead link would just be a tap that did nothing.
 */
export type NoticeMessage = { id: number; title: string; message: string };

type Listener = (notice: NoticeMessage) => void;

const listeners = new Set<Listener>();
let nextId = 1;

export function tell(title: string, message: string): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message);
    return;
  }
  const notice = { id: nextId++, title, message };
  listeners.forEach((listener) => listener(notice));
}

/** For the `Notice` bar: hear every message; returns the way to stop listening. */
export function onNotice(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
