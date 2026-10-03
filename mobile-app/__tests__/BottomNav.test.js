import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BottomNav from '../src/components/BottomNav';
import { LanguageProvider } from '../src/i18n/LanguageContext';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderNav(activeTab = 'feed', onTabSelect = jest.fn()) {
  return render(
    <SafeAreaProvider initialMetrics={initialMetrics}>
      <LanguageProvider language="en">
        <BottomNav activeTab={activeTab} onTabSelect={onTabSelect} />
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

describe('BottomNav', () => {
  it('renders all 5 tabs with accessibility labels', async () => {
    await renderNav('feed');
    expect(screen.getByLabelText('Home')).toBeTruthy();
    expect(screen.getByLabelText('Map')).toBeTruthy();
    expect(screen.getByLabelText('Report')).toBeTruthy();
    expect(screen.getByLabelText('Issues')).toBeTruthy();
    expect(screen.getByLabelText('Profile')).toBeTruthy();
  });

  it('calls onTabSelect when a tab is pressed', async () => {
    const onTabSelect = jest.fn();
    await renderNav('feed', onTabSelect);
    await fireEvent.press(screen.getByLabelText('Report'));
    expect(onTabSelect).toHaveBeenCalledWith('report');
  });

  it('renders FAB in primary state when activeTab is not report', async () => {
    await renderNav('feed');
    const reportBtn = screen.getByLabelText('Report');
    expect(reportBtn.props.accessibilityState).toEqual({ selected: false });
  });

  it('renders FAB in non-primary / inactive state when report flow is active', async () => {
    await renderNav('report');
    const reportBtn = screen.getByLabelText('Report');
    expect(reportBtn.props.accessibilityState).toEqual({ selected: true });
  });
});
