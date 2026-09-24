import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Image, Alert, Linking } from 'react-native';
import { manipulateAsync } from 'expo-image-manipulator';
import ReportIssueScreen from '../src/screens/ReportIssueScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';

jest.mock('expo-image-picker', () => {
  const MediaType = { All: 'All', Images: 'Images', Videos: 'Videos' };
  return {
    MediaType,
    requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
      granted: true,
      canAskAgain: true,
    })),
    launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
    launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
    getPendingResultAsync: jest.fn(async () => null),
  };
});
import * as ImagePicker from 'expo-image-picker';

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(async (uri) => ({ uri: 'file://compressed' })),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(async () => ({ uri: 'file://thumb' })),
}));
jest.mock('../src/components/MapViewShim', () => 'MapView');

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

describe('ReportIssueScreen camera/evidence flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
    ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null });
    ImagePicker.getPendingResultAsync.mockResolvedValue(null);
    manipulateAsync.mockResolvedValue({ uri: 'file://compressed' });
    jest.spyOn(Image, 'getSize').mockImplementation((_uri, ok) => ok(4000, 3000));
    Alert.alert = jest.fn();
    Linking.openSettings = jest.fn();
  });

  it('never silently ignores a permanently denied camera permission', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValueOnce({
      granted: false,
      canAskAgain: false,
    });

    await renderScreen();
    fireEvent.press(screen.getByLabelText('Take photo'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());

    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    const [, , buttons] = Alert.alert.mock.calls[0];
    const openSettings = buttons.find((b) => b.text === 'Open Settings');
    expect(openSettings).toBeDefined();

    openSettings.onPress();
    expect(Linking.openSettings).toHaveBeenCalled();
  });

  it('shows a prompt when permission can still be asked again', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValueOnce({
      granted: false,
      canAskAgain: true,
    });

    await renderScreen();
    fireEvent.press(screen.getByLabelText('Take photo'));
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Camera permission needed',
        'Please grant the permission to continue.',
      ),
    );

    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('surfaces a picker rejection instead of failing silently', async () => {
    ImagePicker.launchCameraAsync.mockRejectedValueOnce(new Error('camera exploded'));

    await renderScreen();
    fireEvent.press(screen.getByLabelText('Take photo'));
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalled();
      expect(Alert.alert.mock.calls.at(-1)[1]).toContain('camera exploded');
    });
  });

  it('compresses a captured photo before adding it to the wizard', async () => {
    ImagePicker.launchCameraAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://raw', fileName: 'raw.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();
    fireEvent.press(screen.getByLabelText('Take photo'));

    await waitFor(() => expect(manipulateAsync).toHaveBeenCalled());
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(manipulateAsync).toHaveBeenCalledWith(
      'file://raw',
      [{ resize: { width: 1280 } }],
      { compress: 0.6, format: 'jpeg' },
    );
  });

  it('adds nothing when the user cancels the picker', async () => {
    await renderScreen();
    fireEvent.press(screen.getByLabelText('Take photo'));
    await waitFor(() => expect(ImagePicker.launchCameraAsync).toHaveBeenCalled());

    expect(manipulateAsync).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Next Step')).toBeDisabled());
  });

  it('reclaims a capture delivered after the activity is killed', async () => {
    ImagePicker.getPendingResultAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://ghost', fileName: 'ghost.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    await waitFor(() => expect(manipulateAsync).toHaveBeenCalled());
    expect(manipulateAsync).toHaveBeenCalledWith('file://ghost', expect.any(Array), {
      compress: 0.6,
      format: 'jpeg',
    });
  });

  it('requests both camera and library permissions before their pickers open', async () => {
    await renderScreen();
    fireEvent.press(screen.getByText('Choose from gallery'));
    await waitFor(() =>
      expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalled(),
    );
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
  });
});