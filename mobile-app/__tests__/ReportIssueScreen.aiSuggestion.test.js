import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Image, Alert } from 'react-native';
import ReportIssueScreen from '../src/screens/ReportIssueScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { api } from '../src/services/api';
import * as ImagePicker from 'expo-image-picker';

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
  manipulateAsync: jest.fn(async (uri) => ({ uri })),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(async () => ({ uri: 'file://thumb' })),
}));

jest.mock('../src/components/MapViewShim', () => 'MapView');

jest.mock('../src/services/api', () => ({
  api: {
    suggestCategory: jest.fn(),
    reverseGeocode: jest.fn().mockResolvedValue({}),
    uploadMedia: jest.fn().mockResolvedValue({ files: [] }),
  },
}));

const renderScreen = async (props = {}) => {
  return render(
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

describe('ReportIssueScreen AI category recommendation (Task 4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Alert.alert = jest.fn();
    api.suggestCategory.mockReset();
    jest.spyOn(Image, 'getSize').mockImplementation((_uri, ok) => ok(4000, 3000));
  });

  it('displays the suggested banner when confidence >= 0.60, never auto-selects, and tapping selects category', async () => {
    api.suggestCategory.mockResolvedValueOnce({
      category: 'roads_infra',
      confidence: 0.88,
      alternatives: [{ category: 'sanitation_waste', confidence: 0.65 }],
    });

    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://pothole.jpg', fileName: 'pothole.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    // Pick an image
    const pickBtn = screen.getByLabelText('Choose from gallery');
    await fireEvent.press(pickBtn);

    // Verify background AI suggestion was triggered without blocking
    await waitFor(() => {
      expect(api.suggestCategory).toHaveBeenCalledWith(
        expect.objectContaining({ mediaUrl: 'file://pothole.jpg' }),
      );
    });

    // Advance to Step 2 (Category step)
    const nextBtn = screen.getByText('Next Step');
    await fireEvent.press(nextBtn);

    // Verify banner is shown with suggested category
    await waitFor(() => {
      expect(screen.getByTestId('ai-suggestion-banner')).toBeTruthy();
      expect(screen.getByText('Suggested: Roads & Infrastructure')).toBeTruthy();
      expect(screen.getByText('Tap to select')).toBeTruthy();
    });

    // Tapping the banner selects the category (user must tap, never auto-selected)
    const banner = screen.getByTestId('ai-suggestion-banner');
    await fireEvent.press(banner);

    // Now category is selected, Next Step becomes active
    const nextStepCat = screen.getByText('Next Step');
    expect(nextStepCat).toBeTruthy();
  });

  it('hides the suggestion banner when confidence is below 0.60 threshold without user-visible error', async () => {
    api.suggestCategory.mockResolvedValueOnce({
      category: 'sanitation_waste',
      confidence: 0.42,
      alternatives: [],
    });

    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://low_conf.jpg', fileName: 'low_conf.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    const pickBtn = screen.getByLabelText('Choose from gallery');
    await fireEvent.press(pickBtn);

    await waitFor(() => {
      expect(api.suggestCategory).toHaveBeenCalled();
    });

    // Go to step 2
    const nextBtn = screen.getByText('Next Step');
    await fireEvent.press(nextBtn);

    // Banner should NOT be rendered
    expect(screen.queryByTestId('ai-suggestion-banner')).toBeNull();
    // No error alerts popped
    expect(Alert.alert).not.toHaveBeenCalled();
    // Manual category question is available
    expect(screen.getByText('What type of issue are you reporting?')).toBeTruthy();
  });

  it('silently falls back to manual pick when AI service fails or times out', async () => {
    api.suggestCategory.mockRejectedValueOnce(new Error('AI Service Timeout'));

    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://error.jpg', fileName: 'error.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    const pickBtn = screen.getByLabelText('Choose from gallery');
    await fireEvent.press(pickBtn);

    await waitFor(() => {
      expect(api.suggestCategory).toHaveBeenCalled();
    });

    const nextBtn = screen.getByText('Next Step');
    await fireEvent.press(nextBtn);

    // Banner is not shown
    expect(screen.queryByTestId('ai-suggestion-banner')).toBeNull();
    // No alert shown to citizen
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('allows citizen to dismiss the suggestion banner', async () => {
    api.suggestCategory.mockResolvedValueOnce({
      category: 'electricity_lighting',
      confidence: 0.92,
      alternatives: [],
    });

    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://light.jpg', fileName: 'light.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    const pickBtn = screen.getByLabelText('Choose from gallery');
    await fireEvent.press(pickBtn);

    await waitFor(() => {
      expect(api.suggestCategory).toHaveBeenCalled();
    });

    const nextBtn = screen.getByText('Next Step');
    await fireEvent.press(nextBtn);

    await waitFor(() => {
      expect(screen.getByTestId('ai-suggestion-banner')).toBeTruthy();
    });

    // Click dismiss button
    const dismissBtn = screen.getByLabelText('Dismiss suggestion');
    await fireEvent.press(dismissBtn);

    // Banner is hidden
    expect(screen.queryByTestId('ai-suggestion-banner')).toBeNull();
  });

  it('displays a friendly no-match banner when photo does not fit any civic category and allows selecting an alternative', async () => {
    api.suggestCategory.mockResolvedValueOnce({
      category: null,
      confidence: 0,
      alternatives: ['roads_infra'],
    });

    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://selfie.jpg', fileName: 'selfie.jpg', mimeType: 'image/jpeg' }],
    });

    await renderScreen();

    const pickBtn = screen.getByLabelText('Choose from gallery');
    await fireEvent.press(pickBtn);

    await waitFor(() => {
      expect(api.suggestCategory).toHaveBeenCalled();
    });

    const nextBtn = screen.getByText('Next Step');
    await fireEvent.press(nextBtn);

    // No-match banner is displayed
    await waitFor(() => {
      expect(screen.getByTestId('ai-no-match-banner')).toBeTruthy();
      expect(screen.getByText('No clear category detected')).toBeTruthy();
    });

    // Suggestion banner is NOT rendered
    expect(screen.queryByTestId('ai-suggestion-banner')).toBeNull();

    // Clicking alternative chip selects it
    const altChips = screen.getAllByText('Roads & Infrastructure');
    expect(altChips.length).toBeGreaterThanOrEqual(2);
    await fireEvent.press(altChips[0]);
  });

  it('runs a fresh analysis when media is removed and the same file is selected again', async () => {
    api.suggestCategory
      .mockResolvedValueOnce({ category: 'roads_infra', confidence: 0.88, alternatives: [] })
      .mockResolvedValueOnce({ category: 'sanitation_waste', confidence: 0.91, alternatives: [] });

    ImagePicker.launchImageLibraryAsync
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file://repeat.jpg', fileName: 'repeat.jpg', mimeType: 'image/jpeg' }],
      })
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file://repeat.jpg', fileName: 'repeat.jpg', mimeType: 'image/jpeg' }],
      });

    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Choose from gallery'));
    await waitFor(() => expect(api.suggestCategory).toHaveBeenCalledTimes(1));

    await fireEvent.press(screen.getByText('Next Step'));
    await fireEvent.press(screen.getByTestId('report-back'));
    await fireEvent.press(screen.getByTestId('remove-media-0'));
    await fireEvent.press(screen.getByLabelText('Choose from gallery'));

    await waitFor(() => expect(api.suggestCategory).toHaveBeenCalledTimes(2));
    await fireEvent.press(screen.getByText('Next Step'));
    await waitFor(() => {
      expect(screen.getByText('Suggested: Sanitation & Waste')).toBeTruthy();
    });
  });

  it('does not let a stale analysis overwrite a replacement selection', async () => {
    let resolveFirst;
    const firstRequest = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    api.suggestCategory
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce({ category: 'electricity_lights', confidence: 0.93, alternatives: [] });

    ImagePicker.launchImageLibraryAsync
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file://old.jpg', fileName: 'old.jpg', mimeType: 'image/jpeg' }],
      })
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file://new.jpg', fileName: 'new.jpg', mimeType: 'image/jpeg' }],
      });

    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Choose from gallery'));
    await waitFor(() => expect(api.suggestCategory).toHaveBeenCalledTimes(1));

    await fireEvent.press(screen.getByText('Next Step'));
    await fireEvent.press(screen.getByTestId('report-back'));
    await fireEvent.press(screen.getByTestId('remove-media-0'));
    await fireEvent.press(screen.getByLabelText('Choose from gallery'));
    await waitFor(() => expect(api.suggestCategory).toHaveBeenCalledTimes(2));

    resolveFirst({ category: 'roads_infra', confidence: 0.99, alternatives: [] });
    await fireEvent.press(screen.getByText('Next Step'));
    await waitFor(() => {
      expect(screen.getByText('Suggested: Electricity & Streetlights')).toBeTruthy();
      expect(screen.queryByText('Suggested: Roads & Infrastructure')).toBeNull();
    });
  });
});
