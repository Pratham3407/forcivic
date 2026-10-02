import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Persistent session + preferences storage.
// - JWT lives in SecureStore (Keychain/Keystore), never AsyncStorage.
// - Cached profile + language pref live in AsyncStorage so the app can render
//   a splash/profile instantly while it validates the token against /users/me.

const TOKEN_KEY = 'forlok.auth.token';
const PROFILE_KEY = 'forlok.profile.cached';
const LANGUAGE_KEY = 'forlok.language';
const THEME_MODE_KEY = 'forlok.themeMode';
const DEFAULT_THEME_MODE = 'system';

export const DEFAULT_LANGUAGE = 'en';
export const SUPPORTED_LANGUAGES = ['en', 'hi', 'gu'];

export async function saveToken(token) {
  if (!token) return;
  if (Platform.OS === 'web') {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } catch {}
    return;
  }
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {}
}

export async function loadToken() {
  try {
    if (Platform.OS === 'web') {
      return await AsyncStorage.getItem(TOKEN_KEY);
    }
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function clearToken() {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(TOKEN_KEY);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  } catch {}
}

export async function saveProfile(profile) {
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile || null));
  } catch {}
}

export async function loadProfile() {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearProfile() {
  try {
    await AsyncStorage.removeItem(PROFILE_KEY);
  } catch {}
}

export async function saveLanguage(language) {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
  } catch {}
}

export async function loadLanguage() {
  try {
    return (await AsyncStorage.getItem(LANGUAGE_KEY)) || DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export async function saveThemeMode(mode) {
  try {
    await AsyncStorage.setItem(THEME_MODE_KEY, mode);
  } catch {}
}

export async function loadThemeMode() {
  try {
    const raw = await AsyncStorage.getItem(THEME_MODE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : DEFAULT_THEME_MODE;
  } catch {
    return DEFAULT_THEME_MODE;
  }
}
