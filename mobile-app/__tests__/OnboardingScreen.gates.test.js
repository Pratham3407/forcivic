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

const fillDetailsAndConfirmLocation = async (user) => {
  await user.type(screen.getByPlaceholderText('Enter your full name'), 'Amit');
  await user.type(screen.getByPlaceholderText('Enter 10-digit number'), '9876543210');
  await user.press(screen.getByText('Next'));
  await waitFor(() => expect(screen.getByText('Location detected')).toBeTruthy());
  await user.press(screen.getByText('Confirm Location'));
};

describe('OnboardingScreen account gates (request-otp honors mode)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.requestOtp.mockResolvedValue({ otpDemo: '123456', expiresInMinutes: 5 });
    api.verifyOtp.mockResolvedValue({ token: 't', user: { phone: '9876543210' } });
  });

  it('login+unknown -> ACCOUNT_NOT_FOUND message and pivot to signup preserves the phone and sends mode=signup', async () => {
    api.requestOtp.mockRejectedValueOnce({ code: 'ACCOUNT_NOT_FOUND', message: 'No account found' });
    api.reverseGeocode.mockResolvedValue({ ...GPS, ...KOLKATA });
    const user = userEvent.setup();
    await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

    await user.press(screen.getByText('Login'));
    await user.type(screen.getByPlaceholderText('Enter 10-digit number'), '9876543210');
    await user.press(screen.getByText('Request OTP'));

    await waitFor(() =>
      expect(
        screen.getByText(
          'No account found for this number. You can create a new account with the same number.'
        )
      ).toBeTruthy()
    );
    expect(screen.getByText('Create an account with this number')).toBeTruthy();

    await user.press(screen.getByText('Create an account with this number'));

    await fillDetailsAndConfirmLocation(user);

    await waitFor(() =>
      expect(api.requestOtp).toHaveBeenLastCalledWith('9876543210', 'signup')
    );
  });

  it('signup+registered -> ACCOUNT_EXISTS message at step 1 and pivot to login preserves the phone and sends mode=login', async () => {
    api.requestOtp.mockRejectedValueOnce({ code: 'ACCOUNT_EXISTS', message: 'Account exists' });
    api.reverseGeocode.mockResolvedValue({ ...GPS, ...KOLKATA });
    const user = userEvent.setup();
    await renderScreen({ coordinates: GPS, locationStatus: 'granted' });

    await fillDetailsAndConfirmLocation(user);

    await waitFor(() =>
      expect(
        screen.getByText(
          'An account already exists for this number. Log in with the same number instead.'
        )
      ).toBeTruthy()
    );
    expect(screen.getByText('Log in with this number')).toBeTruthy();
    expect(screen.getByDisplayValue('9876543210')).toBeTruthy();

    await user.press(screen.getByText('Log in with this number'));
    await waitFor(() => expect(screen.getByDisplayValue('9876543210')).toBeTruthy());
    await user.press(screen.getByText('Request OTP'));

    await waitFor(() =>
      expect(api.requestOtp).toHaveBeenLastCalledWith('9876543210', 'login')
    );
  });

  it('registered login still advances (login tab sends mode=login)', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByText('Login'));
    await user.type(screen.getByPlaceholderText('Enter 10-digit number'), '9876543210');
    await user.press(screen.getByText('Request OTP'));

    await waitFor(() =>
      expect(api.requestOtp).toHaveBeenCalledWith('9876543210', 'login')
    );
  });
});