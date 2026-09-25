import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native';
import OnboardingScreen from '../src/screens/OnboardingScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';

jest.setTimeout(15000);

jest.mock('../src/services/api', () => {
  const actual = jest.requireActual('../src/services/api');
  return {
    ...actual,
    api: {
      ...actual.api,
      reverseGeocode: jest.fn(),
      lookupPincode: jest.fn(),
      requestOtp: jest.fn(),
      verifyOtp: jest.fn(),
    },
  };
});
jest.mock('../src/services/geocode', () => {
  const actual = jest.requireActual('../src/services/geocode');
  return { ...actual, GEOCODE_DEBOUNCE_MS: 0, resolveTypedLocation: jest.fn() };
});

const api = jest.requireMock('../src/services/api').api;
const { resolveTypedLocation } = jest.requireMock('../src/services/geocode');

const GPS = { latitude: 22.5726, longitude: 88.3639 };
const KOLKATA = {
  pincode: '700001',
  state: 'West Bengal',
  city: 'Kolkata',
  district: 'Kolkata',
};

const renderScreen = async (props = {}) => {
  return render(
    <LanguageProvider language="en">
      <OnboardingScreen onAuthSuccess={jest.fn()} {...props} />
    </LanguageProvider>
  );
};

const goToLocationStep = async (user) => {
  await user.type(screen.getByPlaceholderText('Enter your full name'), 'Amit');
  await user.type(screen.getByPlaceholderText('Enter 10-digit number'), '9876543210');
  await user.press(screen.getByText('Next'));
};

describe('OnboardingScreen signup location (D2 — mandatory, non-skippable)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.requestOtp.mockResolvedValue({ otpDemo: '123456', expiresInMinutes: 5 });
    api.verifyOtp.mockResolvedValue({ token: 't', user: { phone: '9876543210' } });
  });

  it('lets signup proceed when GPS auto-detect resolves the area', async () => {
    api.reverseGeocode.mockResolvedValue({ ...GPS, ...KOLKATA });
    const user = userEvent.setup();
    await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

    await goToLocationStep(user);
    await waitFor(() => expect(screen.getByText('Location detected')).toBeTruthy());

    await user.press(screen.getByText('Confirm Location'));
    await waitFor(() => expect(api.requestOtp).toHaveBeenCalled());
  });

  it('blocks signup when GPS is denied and stays blocked until a pincode resolves to coordinates', async () => {
    api.lookupPincode.mockResolvedValue(KOLKATA);
    resolveTypedLocation.mockResolvedValue({ ...GPS, ...KOLKATA });
    const user = userEvent.setup();
    await renderScreen({
      coordinates: null,
      locationStatus: 'denied',
      locationError: { message: 'Location permission needed' },
    });

    await goToLocationStep(user);

    expect(screen.getByText('Confirm Location')).toBeDisabled();

    // Manual fallback still does not bypass the gate on its own.
    await user.press(screen.getAllByText('Use pincode')[0]);
    expect(screen.getByText('Confirm Location')).toBeDisabled();

    await user.type(screen.getByPlaceholderText('Enter 6-digit pincode'), '700001');
    await user.press(screen.getByText('Find area'));

    await waitFor(() => expect(screen.getByText('Area found')).toBeTruthy());
    expect(screen.getByText('Confirm Location')).toBeEnabled();

    await user.press(screen.getByText('Confirm Location'));
    await waitFor(() => expect(api.requestOtp).toHaveBeenCalled());
  });

  it('keeps signup blocked when the manually entered pincode cannot be geocoded', async () => {
    api.lookupPincode.mockResolvedValue(KOLKATA);
    const reject = new Error('No location matches that address or pincode. Try a nearby street, area or your pincode.');
    reject.code = 'GEOCODE_NOT_FOUND';
    resolveTypedLocation.mockRejectedValue(reject);
    const user = userEvent.setup();
    await renderScreen({
      coordinates: null,
      locationStatus: 'denied',
      locationError: { message: 'Location permission needed' },
    });

    await goToLocationStep(user);
    await user.press(screen.getAllByText('Use pincode')[0]);

    await user.type(screen.getByPlaceholderText('Enter 6-digit pincode'), '700001');
    await user.press(screen.getByText('Find area'));

    await waitFor(() =>
      expect(
        screen.getByText('We found your area but could not pin its exact coordinates. Please try again.'),
      ).toBeTruthy(),
    );
    expect(screen.getByText('Confirm Location')).toBeDisabled();
    expect(api.requestOtp).not.toHaveBeenCalled();
  });

  it('sends the resolved coordinates to verify-otp when the account is created', async () => {
    const originalDev = global.__DEV__;
    try {
      Object.defineProperty(globalThis, '__DEV__', {
        value: false,
        configurable: true,
        writable: true,
      });
      api.reverseGeocode.mockResolvedValue({ ...GPS, ...KOLKATA });
      const user = userEvent.setup();
      await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

      await goToLocationStep(user);
      await waitFor(() => expect(screen.getByText('Location detected')).toBeTruthy());
      await user.press(screen.getByText('Confirm Location'));
      await waitFor(() => expect(api.requestOtp).toHaveBeenCalled());

      await user.type(screen.getByPlaceholderText('Enter 6-digit OTP'), '123456');
      await user.press(screen.getByText('Verify OTP'));

      await waitFor(() => expect(api.verifyOtp).toHaveBeenCalled());
      expect(api.verifyOtp).toHaveBeenCalledWith(
        '9876543210',
        '123456',
        expect.objectContaining({
          pincode: '700001',
          latitude: GPS.latitude,
          longitude: GPS.longitude,
        }),
      );
    } finally {
      Object.defineProperty(globalThis, '__DEV__', {
        value: originalDev,
        configurable: true,
        writable: true,
      });
    }
  });

  it('recovers when a watcher tick delivers a new coordinates object while detect is in flight (regression: stuck spinner)', async () => {
    let resolveDetect;
    api.reverseGeocode.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDetect = resolve;
        }),
    );
    const user = userEvent.setup();
    const view = await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

    await goToLocationStep(user);

    expect(screen.getByText('Detecting your location…')).toBeTruthy();

    // App-level watcher tick: SAME fix delivered as a brand-new object identity.
    view.rerender(
      <LanguageProvider language="en">
        <OnboardingScreen
          onAuthSuccess={jest.fn()}
          coordinates={{ latitude: GPS.latitude, longitude: GPS.longitude }}
          locationStatus="granted"
        />
      </LanguageProvider>
    );

    // The original (still in-flight) request must now be able to finish.
    resolveDetect({ ...GPS, ...KOLKATA });

    await waitFor(() => expect(screen.getByText('Location detected')).toBeTruthy());
    await waitFor(() => expect(screen.queryByText('Detecting your location…')).toBeNull());
    expect(screen.getByText('Confirm Location')).toBeEnabled();
    expect(api.reverseGeocode).toHaveBeenCalledTimes(1);
  });

  it('supersedes mid-detect with a newer coordinate fix, resolving regardless of completion order', async () => {
    const NEW_GPS = { latitude: 23.0352739, longitude: 72.5517448 };
    const resolves = [];
    api.reverseGeocode.mockImplementation(
      (lat, lng) =>
        new Promise((resolve) => {
          resolves.push({ lat, lng, resolve });
        }),
    );
    const user = userEvent.setup();
    const view = await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

    await goToLocationStep(user);
    await waitFor(() => expect(resolves).toHaveLength(1));

    // Watcher delivers a genuinely different fix while the first request is pending.
    await view.rerender(
      <LanguageProvider language="en">
        <OnboardingScreen
          onAuthSuccess={jest.fn()}
          coordinates={{ latitude: NEW_GPS.latitude, longitude: NEW_GPS.longitude }}
          locationStatus="granted"
        />
      </LanguageProvider>
    );
    await waitFor(() => expect(resolves).toHaveLength(2));

    // Stale request resolves LAST — it must not win, and must not clear the spinner.
    resolves[0].resolve({ latitude: GPS.latitude, longitude: GPS.longitude, ...KOLKATA });
    resolves[1].resolve({
      latitude: NEW_GPS.latitude,
      longitude: NEW_GPS.longitude,
      ...KOLKATA,
    });

    await waitFor(() => expect(screen.getByText('Location detected')).toBeTruthy());
    await waitFor(() => expect(screen.queryByText('Detecting your location…')).toBeNull());
    expect(screen.getByText('Confirm Location')).toBeEnabled();
  });
});