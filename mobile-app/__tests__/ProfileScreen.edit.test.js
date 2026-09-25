import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native';
import ProfileScreen from '../src/screens/ProfileScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';

jest.setTimeout(15000);

jest.mock('expo-linear-gradient', () => {
  const R = require('react');
  return {
    LinearGradient: ({ children }) =>
      children ? R.createElement(R.Fragment, null, children) : null,
  };
});

jest.mock('../src/services/api', () => {
  const actual = jest.requireActual('../src/services/api');
  return {
    ...actual,
    api: {
      ...actual.api,
      getLeaderboard: jest.fn(),
      lookupPincode: jest.fn(),
    },
  };
});

const api = jest.requireMock('../src/services/api').api;

const USER = {
  id: 'u1',
  name: 'Amit',
  contact: '9876543210',
  pincode: '826001',
  state: 'Jharkhand',
  city: 'Ranchi',
  district: 'Ranchi',
  points: 10,
  verifiedReports: 0,
};

const renderProfile = (user = USER, onUpdateProfile = jest.fn(async (patch) => ({ ...USER, ...patch }))) =>
  render(
    <LanguageProvider language="en">
      <ProfileScreen
        user={user}
        userIssues={[]}
        onUpdateProfile={onUpdateProfile}
        onChangeLanguage={jest.fn()}
        onLogout={jest.fn()}
      />
    </LanguageProvider>
  );

describe('ProfileScreen edit location (pincode -> district propagation)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.getLeaderboard.mockResolvedValue([]);
  });

  it('submits canonical city/district alongside a changed pincode', async () => {
    api.lookupPincode.mockResolvedValue({
      pincode: '826002',
      state: 'Jharkhand',
      city: 'Dhanbad',
      district: 'Dhanbad',
    });
    const onUpdateProfile = jest.fn(async (patch) => ({ ...USER, ...patch }));
    await renderProfile(USER, onUpdateProfile);
    const user = userEvent.setup();

    await user.press(screen.getAllByText('Edit profile')[0]);
    const pincodeInput = screen.getByDisplayValue('826001');
    await user.clear(pincodeInput);
    await user.type(pincodeInput, '826002');

    await user.press(screen.getByText('Save changes'));

    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalled());
    expect(api.lookupPincode).toHaveBeenCalledWith('826002');
    // pincode change carries its India-Post canonical district/city; state is
    // unchanged here so it is not re-sent.
    expect(onUpdateProfile).toHaveBeenCalledWith({
      pincode: '826002',
      city: 'Dhanbad',
      district: 'Dhanbad',
    });
  });

  it('keeps a stale user-chosen district instead of 422ing on a non-Jharkhand pincode', async () => {
    api.lookupPincode.mockResolvedValue({
      pincode: '380001',
      state: 'Gujarat',
      city: 'Ahmedabad',
      district: 'Ahmedabad',
    });
    const onUpdateProfile = jest.fn(async (patch) => ({ ...USER, ...patch }));
    await renderProfile(USER, onUpdateProfile);
    const user = userEvent.setup();

    await user.press(screen.getAllByText('Edit profile')[0]);
    const pincodeInput = screen.getByDisplayValue('826001');
    await user.clear(pincodeInput);
    await user.type(pincodeInput, '380001');

    await user.press(screen.getByText('Save changes'));

    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalled());
    // 'Ahmedabad' is not in the server's Jharkhand district allowlist, so the
    // profile keeps its chosen district rather than failing the whole save.
    expect(onUpdateProfile).toHaveBeenCalledWith({
      pincode: '380001',
      state: 'Gujarat',
      city: 'Ahmedabad',
    });
  });

  it('refetches the district leaderboard once the profile carries the new district', async () => {
    api.lookupPincode.mockResolvedValue({
      pincode: '826002',
      state: 'Jharkhand',
      city: 'Dhanbad',
      district: 'Dhanbad',
    });
    const onUpdateProfile = jest.fn(async (patch) => ({ ...USER, ...patch }));
    const view = await renderProfile(USER, onUpdateProfile);
    const user = userEvent.setup();

    expect(api.getLeaderboard).toHaveBeenCalledWith('Ranchi');

    await user.press(screen.getAllByText('Edit profile')[0]);
    const pincodeInput = screen.getByDisplayValue('826001');
    await user.clear(pincodeInput);
    await user.type(pincodeInput, '826002');
    await user.press(screen.getByText('Save changes'));
    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalled());

    // App.js replaces the user from the PATCH response — new district must drive
    // a leaderboard refetch, not a stale board.
    const updated = { ...USER, pincode: '826002', city: 'Dhanbad', district: 'Dhanbad' };
    view.rerender(
      <LanguageProvider language="en">
        <ProfileScreen
          user={updated}
          userIssues={[]}
          onUpdateProfile={onUpdateProfile}
          onChangeLanguage={jest.fn()}
          onLogout={jest.fn()}
        />
      </LanguageProvider>
    );

    await waitFor(() => expect(api.getLeaderboard).toHaveBeenCalledWith('Dhanbad'));
  });
});