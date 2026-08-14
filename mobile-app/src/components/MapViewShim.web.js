// Web entry: react-native-maps has no web implementation. MapScreen renders
// its canvas fallback on web, so this module just returns null components.
// Marker must be exported for the native branch's JSX reference; it is never
// rendered on web (the native map subtree is gated by Platform.OS).
export default null;
export const Marker = null;
