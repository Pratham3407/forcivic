import React from 'react';
import { render, screen } from '@testing-library/react-native';
import SocialIssueCard from '../src/components/SocialIssueCard';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { getPriorityLevel } from '../src/utils/issueFilters';
import { getCategoryVisual } from '../src/constants/categoryVisuals';

jest.mock('../src/services/api', () => ({
  resolveMediaUrl: (u) => (typeof u === 'string' ? `https://cdn.test/${u}` : u),
}));

// priorityScore is a 1-5 tier score, not 0-100: >=4.5 critical, >=3.5 high,
// >=2.5 medium, otherwise low.
const issue = (overrides = {}) => ({
  _id: 'a1',
  ticketId: 'T-1',
  title: 'Pothole on Main Road',
  description: 'Deep pothole near the junction',
  status: 'In Progress',
  category: 'roads_infra',
  categoryId: 'roads_infra',
  priorityScore: 3.8,
  upvotes: 12,
  commentCount: 3,
  hasUpvoted: false,
  reportedAt: new Date('2026-09-30T10:00:00Z').toISOString(),
  reportedBy: { name: 'Asha Verma' },
  locationName: 'MG Road',
  pincode: '560001',
  ...overrides,
});

const wrap = (props) => (
  <LanguageProvider language="en">
    <SocialIssueCard userPoint={null} {...props} />
  </LanguageProvider>
);

const renderCard = async (props = {}) => render(wrap({ issue: issue(), ...props }));

describe('SocialIssueCard', () => {
  it('renders the issue title and its action counts', async () => {
    await renderCard();
    expect(screen.getByText('Pothole on Main Road')).toBeTruthy();
    expect(screen.getByText(/12\s+Upvote/)).toBeTruthy();
    expect(screen.getByText(/3\s+Comments/)).toBeTruthy();
  });

  it('labels the photo and title tap targets with the issue they open', async () => {
    await renderCard();
    // Previously the photo was an unnamed button -- an unlabelled stop in the
    // screen-reader order.
    const labelled = screen.getAllByLabelText('Open issue: Pothole on Main Road');
    expect(labelled.length).toBeGreaterThanOrEqual(2);
  });

  it('reports the upvote control as selected only once upvoted', async () => {
    // The upvote control is the only button carrying a `selected` state, so
    // collecting those is unambiguous where a name match is not -- the labels
    // differ only by one character ("Upvote" / "Upvoted").
    const selectedStates = () =>
      screen
        .getAllByRole('button')
        .map((b) => b.props.accessibilityState?.selected)
        .filter((value) => value !== undefined);

    const { rerender } = await renderCard();
    expect(selectedStates()).toEqual([false]);

    await rerender(wrap({ issue: issue({ hasUpvoted: true }) }));
    expect(selectedStates()).toEqual([true]);
    expect(screen.getByText(/12\s+Upvoted/)).toBeTruthy();
  });

  it('paints the category pill with the category tone, not the priority tone', async () => {
    // A low-priority safety hazard: the two vocabularies disagree (priority low
    // is neutral, the safety_hazards category is error), which is exactly the
    // case the old code got wrong by borrowing priority colours.
    await renderCard({
      issue: issue({ categoryId: 'safety_hazards', priorityScore: 1.2 }),
    });

    expect(getPriorityLevel(1.2).key).toBe('low');
    expect(getCategoryVisual('safety_hazards').tone).toBe('error');

    const label = screen.getByText('Public Safety Hazards');
    const containerClasses = label.parent.props.className;
    expect(containerClasses).toContain('bg-error-container');
    expect(containerClasses).not.toContain('bg-neutral-container');
    expect(label.props.className).toContain('text-error-container-content');
  });

  it('renders without an issue and survives the null -> real transition', async () => {
    const { rerender } = await render(wrap({ issue: null }));
    expect(screen.toJSON()).toBeNull();

    // useState used to sit *after* the `if (!issue) return null` guard, so this
    // transition changed hook order and React would throw.
    await rerender(wrap({ issue: issue() }));
    expect(screen.getByText('Pothole on Main Road')).toBeTruthy();
  });

  it('localizes the open-issue label', async () => {
    await render(
      <LanguageProvider language="hi">
        <SocialIssueCard userPoint={null} issue={issue()} />
      </LanguageProvider>,
    );
    expect(screen.getAllByLabelText('समस्या खोलें: Pothole on Main Road').length).toBeGreaterThan(0);
  });
});