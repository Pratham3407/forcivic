import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native';
import ReportIssueScreen from '../src/screens/ReportIssueScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';

jest.setTimeout(15000);

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
  })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(),
}));
jest.mock('../src/components/MapViewShim', () => 'MapView');

jest.mock('../src/services/api', () => {
  const actual = jest.requireActual('../src/services/api');
  return { ...actual, api: { ...actual.api, reverseGeocode: jest.fn() } };
});
jest.mock('../src/services/geocode', () => {
  const actual = jest.requireActual('../src/services/geocode');
  return { ...actual, GEOCODE_DEBOUNCE_MS: 0, resolveTypedLocation: jest.fn() };
});

const api = jest.requireMock('../src/services/api').api;
const { resolveTypedLocation } = jest.requireMock('../src/services/geocode');

const GPS = { latitude: 22.5726, longitude: 88.3639 };
const GEOCODED = {
  latitude: 23.0225,
  longitude: 72.5714,
  pincode: '380001',
  state: 'Gujarat',
  city: 'Ahmedabad',
  district: 'Ahmedabad',
};

const renderScreen = async (props = {}) => {
  await render(
    <LanguageProvider language="en">
      <ReportIssueScreen
        onSubmitReport={jest.fn()}
        onCancel={jest.fn()}
        onDone={jest.fn()}
        {...props}
      />
    </LanguageProvider>
  );
};

const goToLocationStep = async (user) => {
  await user.press(screen.getByText('Skip'));
  await user.press(screen.getByText('Roads & Infrastructure'));
  await user.press(screen.getByText('Next Step'));
};

describe('ReportIssueScreen location authority (D1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.reverseGeocode.mockResolvedValue({
      latitude: GPS.latitude,
      longitude: GPS.longitude,
      pincode: '700001',
      state: 'West Bengal',
      city: 'Kolkata',
      district: 'Kolkata',
      address: { road: 'Park Street', city: 'Kolkata', state: 'West Bengal' },
    });
  });

  it('stores the GPS fix when the user never edits the auto-detected location', async () => {
    const user = userEvent.setup();
    const onSubmitReport = jest.fn();
    await renderScreen({ coordinates: GPS, onSubmitReport });

    await goToLocationStep(user);
    await waitFor(() => expect(screen.getByDisplayValue(/Park Street/)).toBeTruthy());

    await user.type(
      screen.getByPlaceholderText(
        'Describe the issue scale, hazard level, and exact landmark…',
      ),
      'Large pothole near the crossing.',
    );
    await user.press(screen.getByText('Next Step'));
    await user.press(screen.getByText('Submit Report'));

    await waitFor(() => expect(onSubmitReport).toHaveBeenCalled());
    const payload = onSubmitReport.mock.calls[0][0];
    expect(payload.latitude).toBe(GPS.latitude);
    expect(payload.longitude).toBe(GPS.longitude);
  });

  it('overwrites the GPS fix with the geocoded point when a far address is typed', async () => {
    const user = userEvent.setup();
    resolveTypedLocation.mockResolvedValue(GEOCODED);
    const onSubmitReport = jest.fn();
    await renderScreen({ coordinates: GPS, onSubmitReport });

    await goToLocationStep(user);
    await waitFor(() => expect(screen.getByDisplayValue(/Park Street/)).toBeTruthy());

    await user.type(screen.getByPlaceholderText('Enter street address'), 'MG Road, Ahmedabad');
    await user.type(screen.getByPlaceholderText('Pincode'), GEOCODED.pincode);
    await user.type(
      screen.getByPlaceholderText(
        'Describe the issue scale, hazard level, and exact landmark…',
      ),
      'Deep pothole on the main road.',
    );

    await waitFor(() =>
      expect(
        screen.getByText(`Pinned to coordinates ${GEOCODED.latitude.toFixed(5)}, ${GEOCODED.longitude.toFixed(5)}`),
      ).toBeTruthy(),
    );

    await user.press(screen.getByText('Next Step'));
    await user.press(screen.getByText('Submit Report'));

    await waitFor(() => expect(onSubmitReport).toHaveBeenCalled());
    const payload = onSubmitReport.mock.calls[0][0];
    expect(payload.latitude).toBe(GEOCODED.latitude);
    expect(payload.longitude).toBe(GEOCODED.longitude);
    expect(payload.pincode).toBe(GEOCODED.pincode);
  });

  it('blocks the report when the typed address cannot be geocoded', async () => {
    const user = userEvent.setup();
    const reject = new Error('No location matches that address or pincode. Try a nearby street, area or your pincode.');
    reject.code = 'GEOCODE_NOT_FOUND';
    resolveTypedLocation.mockRejectedValue(reject);
    const onSubmitReport = jest.fn();
    await renderScreen({ coordinates: null, onSubmitReport });

    await goToLocationStep(user);

    await user.type(screen.getByPlaceholderText('Enter street address'), 'Xyz, Nowhere 1234567890');
    await user.type(screen.getByPlaceholderText('Pincode'), '700001');
    await user.type(
      screen.getByPlaceholderText(
        'Describe the issue scale, hazard level, and exact landmark…',
      ),
      'Deep pothole on the main road.',
    );

    await waitFor(() =>
      expect(screen.getByText('No location matches that address or pincode. Try a nearby street, area or your pincode.')).toBeTruthy(),
    );

    await user.press(screen.getByText('Next Step'));

    expect(
      screen.getByText('We could not pin your chosen area to a location. Check the address or pincode, or use your current location.'),
    ).toBeTruthy();
    expect(screen.queryByText('Submit Report')).toBeNull();
    expect(onSubmitReport).not.toHaveBeenCalled();
  });

  it('does not let a background GPS refresh overwrite a typed location', async () => {
    const user = userEvent.setup();
    resolveTypedLocation.mockResolvedValue(GEOCODED);
    const onSubmitReport = jest.fn();
    const { rerender } = await render(
      <LanguageProvider language="en">
        <ReportIssueScreen
          coordinates={GPS}
          onSubmitReport={onSubmitReport}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </LanguageProvider>,
    );

    await goToLocationStep(user);
    await waitFor(() => expect(screen.getByDisplayValue(/Park Street/)).toBeTruthy());

    await user.type(screen.getByPlaceholderText('Enter street address'), 'MG Road, Ahmedabad');
    await waitFor(() =>
      expect(
        screen.getByText(`Pinned to coordinates ${GEOCODED.latitude.toFixed(5)}, ${GEOCODED.longitude.toFixed(5)}`),
      ).toBeTruthy(),
    );

    // GPS refresh lands AFTER the user typed a far address.
    const newGps = { latitude: 22.573, longitude: 88.364 };
    await rerender(
      <LanguageProvider language="en">
        <ReportIssueScreen
          coordinates={newGps}
          onSubmitReport={onSubmitReport}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </LanguageProvider>,
    );

    await user.type(screen.getByPlaceholderText('Pincode'), GEOCODED.pincode);
    await user.type(
      screen.getByPlaceholderText(
        'Describe the issue scale, hazard level, and exact landmark…',
      ),
      'Deep pothole on the main road.',
    );
    await user.press(screen.getByText('Next Step'));
    await user.press(screen.getByText('Submit Report'));

    await waitFor(() => expect(onSubmitReport).toHaveBeenCalled());
    const payload = onSubmitReport.mock.calls[0][0];
    expect(payload.latitude).toBe(GEOCODED.latitude);
    expect(payload.longitude).toBe(GEOCODED.longitude);
  });
});