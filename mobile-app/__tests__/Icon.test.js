import React from 'react';
import { render } from '@testing-library/react-native';
import Icon, { IconBadge } from '../src/components/Icon';

/** Walk a toJSON() tree and collect the host component names. */
function hostTypes(node) {
  if (!node || typeof node !== 'object') return [];
  const here = node.type ? [String(node.type)] : [];
  const children = Array.isArray(node.children) ? node.children : [];
  return here.concat(...children.map(hostTypes));
}

const svgCount = (json) =>
  hostTypes(json).filter((type) => /Svg/i.test(type)).length;

const renderIcon = async (element) => (await render(element)).toJSON();

describe('Icon', () => {
  it('renders a lucide vector instead of an emoji glyph', async () => {
    expect(svgCount(await renderIcon(<Icon name="home" />))).toBeGreaterThan(0);
  });

  it('no longer renders the legacy text glyph', async () => {
    const json = await renderIcon(<Icon name="arrow_back" size={18} />);
    expect(svgCount(json)).toBeGreaterThan(0);
    // The old implementation rendered a <Text> glyph; that must be gone.
    expect(hostTypes(json)).not.toContain('Text');
  });

  it('resolves the three names the legacy map was missing', async () => {
    for (const name of ['error_outline', 'pin_drop', 'replay']) {
      expect(svgCount(await renderIcon(<Icon name={name} />))).toBeGreaterThan(0);
    }
  });

  it('falls back to a renderable vector for an unknown name', async () => {
    expect(svgCount(await renderIcon(<Icon name="nope_not_real" />))).toBeGreaterThan(
      0,
    );
  });

  it('renders shared CATEGORIES icons verbatim', async () => {
    for (const name of ['Construction', 'AlertTriangle', 'Car', 'CloudRain']) {
      expect(svgCount(await renderIcon(<Icon name={name} />))).toBeGreaterThan(0);
    }
  });

  it('wraps the glyph in a circular container via IconBadge', async () => {
    const json = await renderIcon(<IconBadge name="check_circle" size={20} />);
    expect(svgCount(json)).toBeGreaterThan(0);
    expect(hostTypes(json)).toContain('View');
  });
});