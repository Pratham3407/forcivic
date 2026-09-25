// Single global location source of truth for the whole app.
// Handles permission flow, one-shot position, one watcher, throttled reverse
// geocoding, GPS-disabled state, and app foreground refresh.
//
// Flow:  Permission -> Current Coordinates -> this hook -> reverse geocode -> pincode
//
// One instance is mounted at the App root. Screens receive location data as
// props from App — never start their own watchers.

import { useState, useEffect, useRef, useCallback } from "react";
import { AppState, Linking, Platform } from "react-native";
import * as Location from "expo-location";
import { api } from "../services/api";
import { extractPincode, shouldReverseGeocode } from "../services/geocode";

export const LOCATION_STATUS = {
  IDLE: "idle",
  REQUESTING: "requesting",
  GRANTED: "granted",
  DENIED: "denied",
  PERMANENTLY_DENIED: "permanently_denied",
  SERVICES_DISABLED: "services_disabled",
  ERROR: "error",
};

const WATCH_CONFIG = {
  // Balanced fused location uses Android's GPS + Wi-Fi/cell providers. High
  // accuracy can wait indefinitely indoors when the device has no satellites.
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 5000,
  distanceInterval: 10,
};

const POSITION_CONFIG = {
  accuracy: Location.Accuracy.Low,
  maximumAge: 60000,
  timeout: 12000,
  mayShowUserSettingsDialog: true,
};

const LAST_KNOWN_CONFIG = {
  maxAge: 120000,
  requiredAccuracy: 1000,
};

function normalizePosition(pos) {
  const c = pos.coords || pos;
  return {
    latitude: c.latitude,
    longitude: c.longitude,
    accuracy: c.accuracy ?? null,
    altitude: c.altitude ?? null,
    heading: c.heading ?? null,
    speed: c.speed ?? null,
    timestamp: c.timestamp || pos.timestamp || Date.now(),
  };
}

// Map an expo-location error to a friendly { status, error } pair.
function classifyError(err) {
  const code = String((err && (err.code || err.name)) || "");
  if (/SERVICES_DISABLED|service.*disabl|disabl.*service/i.test(code)) {
    return {
      status: LOCATION_STATUS.SERVICES_DISABLED,
      error: {
        code: "LocationServicesDisabled",
        message:
          "Device location services are disabled. Please enable them in your phone settings.",
      },
    };
  }
  if (/DENIED|PERMISSION/i.test(code)) {
    return {
      status: LOCATION_STATUS.DENIED,
      error: {
        code: "PermissionDenied",
        message: "Location permission is required to find issues near you.",
      },
    };
  }
  return {
    status: LOCATION_STATUS.ERROR,
    error: {
      code: "GpsError",
      message: "Unable to determine current location. Please try again.",
    },
  };
}

export function useUserLocation() {
  const [status, setStatus] = useState(LOCATION_STATUS.IDLE);
  const [error, setError] = useState(null);
  const [coordinates, setCoordinates] = useState(null);
  const [pincode, setPincode] = useState(null);
  const [address, setAddress] = useState(null);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);

  const watcherRef = useRef(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const geocodeInFlightRef = useRef(false);
  const pendingGeocodePointRef = useRef(null);
  const locationGenerationRef = useRef(0);
  const lastGeocodePointRef = useRef(null);
  const lastGeocodeAtRef = useRef(0);
  const lastGeocodeFailedRef = useRef(false);
  const statusRef = useRef(status);
  const appStateRef = useRef(AppState.currentState);

  const clearLocationState = useCallback(() => {
    locationGenerationRef.current += 1;
    pendingGeocodePointRef.current = null;
    setCoordinates(null);
    setPincode(null);
    setAddress(null);
    setIsReverseGeocoding(false);
    lastGeocodePointRef.current = null;
    lastGeocodeAtRef.current = 0;
    lastGeocodeFailedRef.current = false;
  }, []);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Throttled reverse geocoding: device geocoder first, backend proxy as fallback.
  const runReverseGeocode = useCallback(async (coords) => {
    if (!mountedRef.current) return;
    const point = { latitude: coords.latitude, longitude: coords.longitude };

    if (geocodeInFlightRef.current) {
      pendingGeocodePointRef.current = point;
      return;
    }

    if (
      !shouldReverseGeocode(
        lastGeocodePointRef.current,
        point,
        lastGeocodeAtRef.current,
        {
          lastFailed: lastGeocodeFailedRef.current,
        },
      )
    ) {
      return; // user hasn't moved meaningfully — don't burn a network call
    }
    const generation = locationGenerationRef.current;
    geocodeInFlightRef.current = true;
    lastGeocodePointRef.current = point;
    lastGeocodeAtRef.current = Date.now();
    setIsReverseGeocoding(true);

    let result = null;

    try {
      try {
        const deviceResults = await Location.reverseGeocodeAsync(point);
        if (deviceResults && deviceResults.length) {
          const pin = extractPincode(deviceResults[0]);
          if (pin) result = { pincode: pin, address: deviceResults[0], source: "device" };
        }
      } catch (deviceErr) {
        console.warn("[useUserLocation] device reverse-geocode failed:", deviceErr);
      }

      if (!result) {
        try {
          const backendRes = await api.reverseGeocode(point.latitude, point.longitude);
          if (backendRes && backendRes.pincode) {
            result = {
              pincode: backendRes.pincode,
              address: backendRes.address || null,
              source: "backend",
            };
          }
        } catch (backendErr) {
          console.warn("[useUserLocation] backend reverse-geocode failed:", backendErr);
        }
      }
    } finally {
      geocodeInFlightRef.current = false;
      if (!mountedRef.current) return;
      setIsReverseGeocoding(false);
      const pendingPoint = pendingGeocodePointRef.current;
      pendingGeocodePointRef.current = null;
      if (pendingPoint) {
        Promise.resolve().then(() => runReverseGeocode(pendingPoint));
      }
    }

    if (!mountedRef.current || generation !== locationGenerationRef.current) return;
    lastGeocodeFailedRef.current = !result;

    if (result) {
      setPincode((prev) => (prev === result.pincode ? prev : result.pincode));
      setAddress(result.address || null);
      setError(null);
    } else {
      setPincode(null);
      setAddress(null);
      setError({
        code: "PincodeUnavailable",
        message: "Location available but pincode unavailable right now.",
      });
    }
  }, []);

  const onPositionUpdate = useCallback(
    (coords) => {
      if (!mountedRef.current) return;
      setCoordinates(coords);
      setStatus(LOCATION_STATUS.GRANTED);
      setError(null);
      runReverseGeocode(coords);
    },
    [runReverseGeocode],
  );

  // One-shot position refresh. Returns latest coordinates (or null on failure).
  const refreshLocation = useCallback(async () => {
    try {
      const pos = await Location.getCurrentPositionAsync(POSITION_CONFIG);
      const coords = normalizePosition(pos);
      if (mountedRef.current) {
        setCoordinates(coords);
        setStatus(LOCATION_STATUS.GRANTED);
        setError(null);
      }
      runReverseGeocode(coords);
      return coords;
    } catch (err) {
      // A recent fused/network fix is still useful when Android cannot obtain
      // a fresh satellite fix indoors or immediately after permission grant.
      try {
        const lastKnown = await Location.getLastKnownPositionAsync(LAST_KNOWN_CONFIG);
        if (lastKnown && mountedRef.current) {
          const coords = normalizePosition(lastKnown);
          setCoordinates(coords);
          setStatus(LOCATION_STATUS.GRANTED);
          setError(null);
          runReverseGeocode(coords);
          return coords;
        }
      } catch (lastKnownError) {
        console.warn("[useUserLocation] last-known location failed:", lastKnownError);
      }
      const classified = classifyError(err);
      if (mountedRef.current) {
        clearLocationState();
        setStatus(classified.status);
        setError(classified.error);
      }
      return null;
    }
  }, [clearLocationState, runReverseGeocode]);

  // Single global watcher — create once, reuse everywhere, remove on unmount.
  const startWatcher = useCallback(async () => {
    if (watcherRef.current) return;
    try {
      watcherRef.current = await Location.watchPositionAsync(WATCH_CONFIG, (pos) =>
        onPositionUpdate(normalizePosition(pos)),
      );
    } catch (err) {
      console.warn("[useUserLocation] watchPositionAsync failed:", err);
      if (mountedRef.current) {
        const classified = classifyError(err);
        clearLocationState();
        setStatus(classified.status);
        setError(classified.error);
      }
    }
  }, [clearLocationState, onPositionUpdate]);

  const stopWatcher = useCallback(() => {
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }
  }, []);

  const openSettings = useCallback(() => {
    if (Platform.OS === "web") return;
    Linking.openSettings().catch(() => {});
  }, []);

  // Full init: permission -> services check -> one-shot position -> watcher -> geocode.
  const initLocation = useCallback(async () => {
    if (busyRef.current) {
      const coords = await refreshLocation();
      if (coords) await startWatcher();
      return coords;
    }
    busyRef.current = true;

    try {
      clearLocationState();
      setStatus(LOCATION_STATUS.REQUESTING);
      setError(null);

      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        perm = await Location.requestForegroundPermissionsAsync();
      }

      if (!perm.granted) {
        const permanentlyDenied = !perm.canAskAgain;
        clearLocationState();
        setStatus(
          permanentlyDenied ? LOCATION_STATUS.PERMANENTLY_DENIED : LOCATION_STATUS.DENIED,
        );
        setError(
          permanentlyDenied
            ? {
                code: "PermissionDeniedPermanent",
                message:
                  "Location permission was permanently denied. Enable it in Settings to continue.",
              }
            : {
                code: "PermissionDenied",
                message: "Location permission is required to find issues near you.",
              },
        );
        return;
      }

      // Permission granted does not guarantee GPS is enabled — check separately.
      try {
        let provider = await Location.getProviderStatusAsync();
        if (provider && provider.locationServicesEnabled === false) {
          if (Platform.OS === "android") {
            try {
              await Location.enableNetworkProviderAsync();
              provider = await Location.getProviderStatusAsync();
            } catch {
              // The user may dismiss the system prompt; classify the provider below.
            }
          }
        }
        if (provider && provider.locationServicesEnabled === false) {
          clearLocationState();
          setStatus(LOCATION_STATUS.SERVICES_DISABLED);
          setError({
            code: "LocationServicesDisabled",
            message:
              "Device location services are disabled. Please enable them in your phone settings.",
          });
          return;
        }
      } catch (err) {
        // getProviderStatusAsync is Android-only — iOS errors here are fine.
      }

      setStatus(LOCATION_STATUS.GRANTED);
      const coords = await refreshLocation(); // sets coordinates + triggers reverse geocode
      // Start the watcher even when the one-shot fix failed: the Balanced-accuracy
      // watch uses the network/cell provider too, which often still fixes indoors.
      await startWatcher();
      if (!coords) return;
    } catch (err) {
      console.warn("[useUserLocation] init failed:", err);
      const classified = classifyError(err);
      if (mountedRef.current) {
        clearLocationState();
        setStatus(classified.status);
        setError(classified.error);
      }
    } finally {
      busyRef.current = false;
    }
  }, [clearLocationState, refreshLocation, startWatcher]);

  // Start on mount, clean up watcher + subscriptions on unmount.
  useEffect(() => {
    mountedRef.current = true;
    initLocation();
    return () => {
      mountedRef.current = false;
      stopWatcher();
    };
  }, [initLocation, stopWatcher]);

  // App returned to foreground: refresh location once, restart watcher if it died,
  // or re-check permission if it was previously permanently denied.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      if (nextState !== "active" || prevState === "active") return;

      const currentStatus = statusRef.current;
      if (currentStatus === LOCATION_STATUS.PERMANENTLY_DENIED) {
        (async () => {
          const perm = await Location.getForegroundPermissionsAsync();
          if (perm.granted) initLocation();
        })();
      } else if (
        currentStatus === LOCATION_STATUS.GRANTED ||
        currentStatus === LOCATION_STATUS.ERROR ||
        currentStatus === LOCATION_STATUS.SERVICES_DISABLED
      ) {
        refreshLocation();
        startWatcher();
      }
    });
    return () => sub.remove();
  }, [refreshLocation, startWatcher, initLocation]);

  return {
    status,
    error,
    coordinates,
    pincode,
    address,
    isReverseGeocoding,
    refreshLocation,
    retry: initLocation,
    openSettings,
  };
}
