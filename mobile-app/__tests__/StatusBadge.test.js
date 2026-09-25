import React from 'react';
import { render, screen } from '@testing-library/react-native';
import StatusBadge from '../src/components/StatusBadge';
import { LanguageProvider } from '../src/i18n/LanguageContext';

const renderBadge = async (status) =>
  render(
    <LanguageProvider language="en">
      <StatusBadge status={status} />
    </LanguageProvider>
  );

describe('StatusBadge', () => {
  it('renders a lifecycle status label (Resolved)', async () => {
    await renderBadge('Resolved');
    expect(screen.getByText('Resolved')).toBeTruthy();
  });

  it('renders the Flagged moderation label', async () => {
    await renderBadge('Flagged');
    expect(screen.getByText('Flagged')).toBeTruthy();
  });

  it('falls back to Reported for an unknown status', async () => {
    await renderBadge('Mystery Status');
    expect(screen.getByText('Reported')).toBeTruthy();
  });
});