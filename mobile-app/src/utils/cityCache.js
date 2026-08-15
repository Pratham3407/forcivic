// In-memory cache for the state → city dataset served by our own backend
// (/location/states, /location/cities). Fetched once per state per session,
// with single-flight dedup so a repeated picker open never double-fetches.
// No third-party requests ever come from the signup screen.

import { api } from '../services/api';

const cache = new Map(); // state -> [city, ...]
const inflight = new Map(); // state -> promise

export const getCitiesCached = async (state) => {
  if (!state) return [];
  if (cache.has(state)) return cache.get(state);
  if (inflight.has(state)) return inflight.get(state);
  const promise = api
    .getCities(state)
    .then((cities) => {
      cache.set(state, cities);
      inflight.delete(state);
      return cities;
    })
    .catch((err) => {
      inflight.delete(state);
      throw err;
    });
  inflight.set(state, promise);
  return promise;
};

export const clearCityCache = () => {
  cache.clear();
  inflight.clear();
};