import { normalizeGeocodeResult, resolveTypedLocation } from '../src/services/geocode';
import { api } from '../src/services/api';

jest.mock('../src/services/api', () => ({
  api: { geocodeAddress: jest.fn() },
}));

describe('normalizeGeocodeResult', () => {
  it('produces the canonical location shape from a geocode response', () => {
    const out = normalizeGeocodeResult({
      latitude: 23.0225,
      longitude: 72.5714,
      pincode: '380001',
      state: 'Gujarat',
      city: 'Ahmedabad',
      district: 'Ahmedabad',
      displayName: 'MG Road, Ahmedabad',
    });
    expect(out).toEqual({
      latitude: 23.0225,
      longitude: 72.5714,
      pincode: '380001',
      state: 'Gujarat',
      city: 'Ahmedabad',
      district: 'Ahmedabad',
      displayName: 'MG Road, Ahmedabad',
    });
  });

  it('returns null when coordinates are missing (front-end candidate only)', () => {
    expect(normalizeGeocodeResult({ pincode: '380001' })).toBeNull();
    expect(normalizeGeocodeResult(null)).toBeNull();
    expect(normalizeGeocodeResult({ latitude: 'nope', longitude: 0 })).toBeNull();
  });

  it('drops a malformed pincode instead of storing it', () => {
    const out = normalizeGeocodeResult({ latitude: 1, longitude: 2, pincode: 'not-a-pin' });
    expect(out.pincode).toBeNull();
  });
});

describe('resolveTypedLocation', () => {
  beforeEach(() => {
    api.geocodeAddress.mockReset();
  });

  it('geocodes a typed address through the shared api and returns normalized coords', async () => {
    api.geocodeAddress.mockResolvedValue({
      latitude: 23.0225,
      longitude: 72.5714,
      pincode: '380001',
      state: 'Gujarat',
      city: 'Ahmedabad',
      district: 'Ahmedabad',
    });
    const out = await resolveTypedLocation('  MG Road, Ahmedabad  ');
    expect(api.geocodeAddress).toHaveBeenCalledWith('MG Road, Ahmedabad');
    expect(out.longitude).toBe(72.5714);
  });

  it('rejects short queries without hitting the network', async () => {
    await expect(resolveTypedLocation('ab')).rejects.toMatchObject({ code: 'GEOCODE_TOO_SHORT' });
    expect(api.geocodeAddress).not.toHaveBeenCalled();
  });

  it('maps a backend GEOCODE_NOT_FOUND to the shared GEOCODE_NOT_FOUND error', async () => {
    const err = new Error('not found');
    err.code = 'GEOCODE_NOT_FOUND';
    api.geocodeAddress.mockRejectedValue(err);
    await expect(resolveTypedLocation('Somewhere 12345')).rejects.toMatchObject({
      code: 'GEOCODE_NOT_FOUND',
    });
  });

  it('maps a backend PINCODE_NOT_FOUND to the shared GEOCODE_NOT_FOUND error', async () => {
    const err = new Error('no matches');
    err.code = 'PINCODE_NOT_FOUND';
    api.geocodeAddress.mockRejectedValue(err);
    await expect(resolveTypedLocation('999999')).rejects.toMatchObject({
      code: 'GEOCODE_NOT_FOUND',
    });
  });

  it('rejects when the response carries no usable coordinates', async () => {
    api.geocodeAddress.mockResolvedValue({ pincode: '380001' });
    await expect(resolveTypedLocation('Ahmedabad')).rejects.toMatchObject({
      code: 'GEOCODE_NOT_FOUND',
    });
  });

  it('lets network errors through unchanged for the caller to surface', async () => {
    const err = new Error('Cannot reach the server.');
    err.code = 'NETWORK_ERROR';
    err.status = 0;
    api.geocodeAddress.mockRejectedValue(err);
    await expect(resolveTypedLocation('Ahmedabad')).rejects.toEqual(err);
  });
});