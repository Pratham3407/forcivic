// Native entry: real react-native-maps. Web bundle resolves the .web.js twin
// instead, so the native module is never evaluated on web.
// react-native-maps >= 1.20 no longer exposes MapView.Marker as a static —
// Marker is a named export. Export both so MapScreen never touches the
// removed static property.
export { default, Marker } from 'react-native-maps';
