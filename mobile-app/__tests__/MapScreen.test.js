import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import MapScreen from '../src/screens/MapScreen';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { DEFAULT_ISSUE_FILTERS } from '../src/utils/issueFilters';
import { resolveTokens } from '../src/theme/palette';

jest.setTimeout(15000);

// react-native-maps has no native module under Jest. The screen only needs
// animateToRegion/fitToCoordinates to exist, because those calls are guarded.
jest.mock('react-native-maps', () => {
  const R = require('react');
  const { View } = require('react-native');
  const MapView = R.forwardRef((props, ref) => {
    R.useImperativeHandle(ref, () => ({
      animateToRegion: jest.fn(),
      fitToCoordinates: jest.fn(),
    }));
    return R.createElement(View, { testID: 'map-view' }, props.children);
  });
  // Marker must stay pressable, otherwise the screen's onPress never fires and
  // every preview-sheet test silently no-ops.
  const Marker = ({ children, onPress, coordinate, anchor, tracksViewChanges }) =>
    R.createElement(View, { testID: 'issue-marker', onPress }, children);
  return { __esModule: true, default: MapView, Marker };
});

jest.mock('../src/services/api', () => ({
  resolveMediaUrl: (u) => (typeof u === 'string' ? `https://cdn.test/${u}` : u),
}));

const issue = (overrides = {}) => ({
  _id: 'm1',
  ticketId: 'T-9',
  title: 'Broken streetlight',
  description: 'Out for two nights now',
  status: 'Reported',
  category: 'roads_infra',
  priorityScore: 3.8,
  upvotes: 2,
  commentCount: 0,
  reportedAt: new Date('2026-09-30T10:00:00Z').toISOString(),
  locationName: 'MG Road',
  location: { type: 'Point', coordinates: [77.5946, 12.9716] },
  ...overrides,
});

const baseProps = {
  issues: [issue()],
  totalIssues: 1,
  filters: DEFAULT_ISSUE_FILTERS,
  onFiltersChange: jest.fn(),
  onSelectIssue: jest.fn(),
  userLocation: {
    coordinates: { latitude: 12.97, longitude: 77.59 },
    status: 'ready',
    error: null,
    refreshLocation: jest.fn(),
    retry: jest.fn(),
    openSettings: jest.fn(),
  },
};

const renderMap = async (props = {}, { language = 'en', scheme = 'light' } = {}) =>
  render(
    <LanguageProvider language={language}>
      <ThemeProvider
        value={{
          mode: scheme,
          scheme,
          ready: true,
          setMode: jest.fn(),
          toggleScheme: jest.fn(),
        }}
      >
        <MapScreen {...baseProps} {...props} />
      </ThemeProvider>
    </LanguageProvider>,
  );

// Every helper takes the render result rather than reading the module-level
// `screen`, which points at whichever render ran most recently. With several
// renders per file that silently retargets queries at a stale tree.
const collectZIndices = (result) => {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    const style = node.props?.style;
    for (const entry of (Array.isArray(style) ? style.flat(4) : [style])) {
      if (entry && typeof entry === 'object' && typeof entry.zIndex === 'number') {
        found.push(entry.zIndex);
      }
    }
    (node.children ?? []).forEach(walk);
  };
  walk(result.toJSON());
  return found;
};

// Pressing a marker opens the preview sheet. fireEvent already wraps in act;
// wrapping it again nests scopes and detaches the tree from the result object.
const openSheet = async (result) => {
  fireEvent.press(result.getByTestId('issue-marker'));
};

// The sheet measures itself with onLayout, and the "35% of sheet height" rule is
// meaningless until that has fired, so drag tests report a 400px sheet first.
const layoutSheet = (result) => {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    node.props?.onLayout?.({ nativeEvent: { layout: { height: 400, width: 400 } } });
    (node.children ?? []).forEach(walk);
  };
  walk(result.toJSON());
};

const drag = (result, dy, vy = 0) => {
  let handlers = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || handlers) return;
    if (node.props?.onMoveShouldSetPanResponder) handlers = node.props;
    (node.children ?? []).forEach(walk);
  };
  walk(result.toJSON());
  if (!handlers) throw new Error('sheet pan responder not found');
  handlers.onMoveShouldSetPanResponder({ dy, vy, dx: 0, moveX: 0, moveY: 0 });
  handlers.onPanResponderMove({}, { dy, vy, dx: 0, moveX: 0, moveY: 0 });
  handlers.onPanResponderRelease({}, { dy, vy, dx: 0, moveX: 0, moveY: 0 });
};

describe('MapScreen overlay layering', () => {
  // This screen keeps its z-index stack in literal style props rather than
  // className on purpose: these overlays sit on top of react-native-maps, where
  // Android z-ordering is easy to break and hard to eyeball. If a refactor moves
  // them onto utilities, this test is the reminder the order is load-bearing.
  it('pins the search rail above the zoom controls', async () => {
    const result = await renderMap();
    expect(collectZIndices(result)).toEqual([0, 40, 20]);
  });

  it('keeps the empty-state overlay below the search rail', async () => {
    // With nothing to show, the empty overlay mounts at 25 -- still under the
    // rail at 40, so a filter chip is never covered by the message.
    const result = await renderMap({ issues: [], totalIssues: 0 });
    const zs = collectZIndices(result);
    expect(zs).toContain(25);
    expect(zs).toContain(40);
    expect(Math.max(...zs)).toBe(40);
  });

  it('lifts the preview sheet above every other overlay', async () => {
    const result = await renderMap();
    await openSheet(result);
    layoutSheet(result);
    const zs = collectZIndices(result);
    expect(zs).toContain(50);
    expect(Math.max(...zs)).toBe(50);
  });
});

describe('MapScreen accessibility', () => {
  it('labels the icon-only map controls', async () => {
    const result = await renderMap();

    // These were bare icons with no label at all.
    expect(result.getByLabelText('Zoom in')).toBeTruthy();
    expect(result.getByLabelText('Zoom out')).toBeTruthy();
    expect(result.getByLabelText('My location')).toBeTruthy();
  });

  it('localizes the control labels', async () => {
    const result = await renderMap({}, { language: 'hi' });
    expect(result.getByLabelText('ज़ूम इन करें')).toBeTruthy();
    expect(result.getByLabelText('मेरी लोकेशन')).toBeTruthy();
  });

  it('names the current value of each filter chip', async () => {
    const result = await renderMap({
      filters: { ...DEFAULT_ISSUE_FILTERS, priority: 'high' },
    });
    expect(result.getByLabelText('Priority: High')).toBeTruthy();
  });

  it('labels the directions control inside the preview sheet', async () => {
    const result = await renderMap();
    await openSheet(result);

    // IconButton requires a label, so this cannot be rendered unlabelled.
    expect(result.getByLabelText('Directions')).toBeTruthy();
  });
});

describe('MapScreen theming', () => {
  it('paints overlays from the active scheme, not a hardcoded light palette', async () => {
    const light = resolveTokens('light');
    const dark = resolveTokens('dark');
    expect(light['base-100']).not.toBe(dark['base-100']);
    expect(light.primary).not.toBe(dark.primary);

    // The bug this fixes: every surface read the legacy light-only COLORS table,
    // so the map screen ignored dark mode and kept the old blue primary. The
    // overlay now paints through semantic utilities that follow the scheme.
    for (const scheme of ['light', 'dark']) {
      const result = await renderMap({}, { scheme });
      expect(JSON.stringify(result.toJSON())).toContain('bg-base-200');
    }
  });
});

describe('MapScreen sheet drag', () => {
  // The dismiss thresholds are behavioural, not cosmetic: dy > 6 gates the
  // gesture, then it closes on dy > 120, dy > 35% of sheet height, or a flick
  // (vy > 0.8 with dy > 40). Changing the arithmetic silently makes the sheet
  // either impossible to dismiss or dismiss on every touch.
  // Each drag test gets a fresh render. Reusing one across tests would leak the
  // previous test's sheet state (open or dismissed) into the next assertion.
  const openSheetAndLayout = async (props) => {
    const result = await renderMap(props);
    await openSheet(result);
    layoutSheet(result);
    return result;
  };

  it('opens the preview sheet when a marker is pressed', async () => {
    const result = await renderMap();
    await openSheet(result);
    expect(result.getByText('Broken streetlight')).toBeTruthy();
  });

  it('ignores a drag too small to be intentional', async () => {
    const result = await openSheetAndLayout();
    drag(result, 4);
    expect(result.getByText('Broken streetlight')).toBeTruthy();
  });

  it('dismisses on a long downward drag', async () => {
    const result = await openSheetAndLayout();
    drag(result, 200);
    expect(result.queryByText('Broken streetlight')).toBeNull();
  });

  it('dismisses on a short fast flick', async () => {
    const result = await openSheetAndLayout();
    // 50px is under the 120px threshold and under 35% of 400px, so only the
    // velocity rule can close it.
    drag(result, 50, 1.2);
    expect(result.queryByText('Broken streetlight')).toBeNull();
  });

  it('keeps the sheet for a slow drag under every threshold', async () => {
    const result = await openSheetAndLayout();
    drag(result, 50, 0.1);
    expect(result.getByText('Broken streetlight')).toBeTruthy();
  });
});