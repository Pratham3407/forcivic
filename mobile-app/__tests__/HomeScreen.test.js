import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native';
import Header from '../src/components/Header';
import BottomNav from '../src/components/BottomNav';
import HomeScreen from '../src/screens/HomeScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { DEFAULT_ISSUE_FILTERS } from '../src/utils/issueFilters';

jest.setTimeout(15000);

jest.mock('expo-linear-gradient', () => {
  const R = require('react');
  return {
    LinearGradient: ({ children }) =>
      children ? R.createElement(R.Fragment, null, children) : null,
  };
});

jest.mock('../src/services/api', () => ({
  resolveMediaUrl: (u) => (typeof u === 'string' ? `https://cdn.test/${u}` : u),
}));

const withLang = (node, language = 'en') => (
  <LanguageProvider language={language}>{node}</LanguageProvider>
);

const issue = (overrides = {}) => ({
  _id: 'a1',
  ticketId: 'T-1',
  title: 'Pothole on Main Road',
  description: 'Deep pothole near the junction',
  status: 'Reported',
  categoryId: 'roads_infra',
  category: 'roads_infra',
  priorityScore: 3.8,
  upvotes: 4,
  commentCount: 1,
  reportedAt: new Date('2026-09-30T10:00:00Z').toISOString(),
  reportedBy: { name: 'Asha Verma' },
  locationName: 'MG Road',
  pincode: '560001',
  ...overrides,
});

describe('Header', () => {
  it('labels the notification bell', async () => {
    await render(withLang(<Header pincode="560001" userName="Asha" onOpenNotifications={jest.fn()} />));

    // Previously an icon-only TouchableOpacity with no label, i.e. announced as
    // an unlabelled button.
    expect(screen.getByLabelText('Notifications')).toBeTruthy();
  });

  it('opens notifications on press', async () => {
    const onOpen = jest.fn();
    await render(withLang(<Header pincode="560001" onOpenNotifications={onOpen} />));
    await userEvent.press(screen.getByLabelText('Notifications'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows the pincode only when one is known', async () => {
    const { rerender } = await render(withLang(<Header pincode="560001" />));
    expect(screen.getByText(/560001/)).toBeTruthy();

    await rerender(withLang(<Header pincode="" />));
    expect(screen.queryByText(/560001/)).toBeNull();
  });
});

describe('BottomNav', () => {
  const tabs = ['Home', 'Map', 'Report', 'Issues', 'Profile'];

  it('renders every tab with a label', async () => {
    await render(withLang(<BottomNav activeTab="feed" onTabSelect={jest.fn()} />));
    for (const label of tabs) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
  });

  it('reports only the active tab as selected', async () => {
    await render(withLang(<BottomNav activeTab="map" onTabSelect={jest.fn()} />));
    expect(screen.getByLabelText('Map').props.accessibilityState).toEqual({ selected: true });

    for (const label of ['Home', 'Report', 'Issues', 'Profile']) {
      expect(screen.getByLabelText(label).props.accessibilityState).toEqual({ selected: false });
    }
  });

  it('reports the tab key on press', async () => {
    const onTabSelect = jest.fn();
    await render(withLang(<BottomNav activeTab="feed" onTabSelect={onTabSelect} />));
    await userEvent.press(screen.getByLabelText('Issues'));
    expect(onTabSelect).toHaveBeenCalledWith('my_issues');
  });

  it('keeps a minimum 44px touch target on every tab', async () => {
    await render(withLang(<BottomNav activeTab="feed" onTabSelect={jest.fn()} />));
    for (const label of tabs) {
      expect(screen.getByLabelText(label).props.className).toContain('min-h-tap');
    }
  });
});

describe('HomeScreen', () => {
  const baseProps = {
    issues: [issue(), issue({ _id: 'a2', ticketId: 'T-2', title: 'Broken streetlight' })],
    totalIssues: 2,
    pincode: '560001',
    userName: 'Asha Verma',
    onRefresh: jest.fn(),
    onClearFilters: jest.fn(),
    onShowMap: jest.fn(),
    onSelectIssue: jest.fn(),
    onUpvoteIssue: jest.fn(),
    onFlagIssue: jest.fn(),
    onReport: jest.fn(),
  };

  const renderHome = async (props = {}, language = 'en') =>
    render(withLang(<HomeScreen {...baseProps} {...props} />, language));

  it('greeting, ward area and result count come from the locale', async () => {
    await renderHome();
    expect(screen.getByText('Good day, Asha')).toBeTruthy();
    expect(screen.getByText(/Ward Area/)).toBeTruthy();
    expect(screen.getByText('2 of 2 issues')).toBeTruthy();
  });

  it('filters the shared dataset locally without touching the backend', async () => {
    await renderHome();
    await userEvent.type(screen.getByPlaceholderText('Search issues or area…'), 'streetlight');

    expect(screen.getByText('Broken streetlight')).toBeTruthy();
    expect(screen.queryByText('Pothole on Main Road')).toBeNull();
    expect(screen.getByText('1 of 2 issues')).toBeTruthy();
    expect(baseProps.onRefresh).not.toHaveBeenCalled();
  });

  it('localizes the active-filter summary instead of leaking the raw tier', async () => {
    await renderHome(
      {
        filters: { ...DEFAULT_ISSUE_FILTERS, priority: 'high', status: 'open', category: 'roads_infra' },
      },
      'hi',
    );

    const summary = screen.getByLabelText(/फ़िल्टर लागू/);
    expect(summary).toBeTruthy();
    // The bug: the summary interpolated filters.priority, so it read "high".
    expect(summary.props.accessibilityLabel).not.toMatch(/high|medium|low/);
    expect(summary.props.accessibilityLabel).toMatch(/उच्च/);
  });

  it('shows the loading state before any issue arrives', async () => {
    await renderHome({ issues: [], totalIssues: 0, feedStatus: 'loading' });
    expect(screen.getByText('Loading civic issues…')).toBeTruthy();
  });

  it('offers "report" when the ward has no issues', async () => {
    await renderHome({ issues: [], totalIssues: 0 });
    expect(screen.getByText('No issues found in your area yet.')).toBeTruthy();
    // The header CTA and the empty-state CTA share a label; scope to the last
    // one, which belongs to the empty state.
    await userEvent.press(screen.getAllByLabelText('Report an Issue').pop());
    expect(baseProps.onReport).toHaveBeenCalled();
  });

  it('offers "clear filters" when filters exclude everything', async () => {
    await renderHome({
      issues: [],
      totalIssues: 2,
      filters: { ...DEFAULT_ISSUE_FILTERS, category: 'water_supply' },
    });
    expect(screen.getByText('No issues match your filters')).toBeTruthy();
    await userEvent.press(screen.getAllByLabelText('Clear').pop());
    expect(baseProps.onClearFilters).toHaveBeenCalled();
  });
});