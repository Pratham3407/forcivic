import React, { useEffect, useState } from 'react';
import { Marker } from './MapViewShim';

// Custom marker child views are broken on Android + New Architecture (Fabric):
// with tracksViewChanges={false} from the first frame, react-native-maps
// snapshots the marker view before it has laid out and renders a blank pin
// (tap target exists, nothing visible). The map renders, the user dot renders,
// but every issue pin is invisible. This is a well-documented react-native-maps
// regression for RN 0.81 / Expo SDK 54 (see react-native-maps #5877, #5836).
//
// Community-tested workaround: start with tracksViewChanges={true} so the
// native side captures the laid-out view, then flip to false after a short
// delay so the marker stops re-rendering every frame (which would eat CPU).
const TRACK_VIEWS_CHANGE_TIMEOUT_MS = 600;

export default function IssueMarker({ coordinate, onPress, anchor, alwaysTrack = false, children }) {
  const [tracking, setTracking] = useState(true);

  useEffect(() => {
    if (alwaysTrack) {
      setTracking(true);
      return undefined;
    }
    const timer = setTimeout(() => setTracking(false), TRACK_VIEWS_CHANGE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [alwaysTrack]);

  return (
    <Marker coordinate={coordinate} onPress={onPress} anchor={anchor} tracksViewChanges={tracking}>
      {children}
    </Marker>
  );
}
