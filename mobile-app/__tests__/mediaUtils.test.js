import { Image } from 'react-native';
import { manipulateAsync } from 'expo-image-manipulator';
import {
  MAX_VIDEO_SECONDS,
  compressImage,
  isVideoAsset,
  toMediaEntry,
} from '../src/utils/mediaUtils';

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

describe('mediaUtils', () => {
  describe('isVideoAsset', () => {
    it('flags video mime types', () => {
      expect(isVideoAsset({ mimeType: 'video/mp4' })).toBe(true);
    });

    it('flags video file extensions when no mime type is present', () => {
      expect(isVideoAsset({ uri: 'file://clip.MOV' })).toBe(true);
      expect(isVideoAsset({ fileName: 'evidence.webm' })).toBe(true);
    });

    it('does not flag images', () => {
      expect(isVideoAsset({ mimeType: 'image/jpeg', fileName: 'a.jpg' })).toBe(false);
    });
  });

  describe('toMediaEntry', () => {
    it('normalizes a bare image asset', () => {
      expect(toMediaEntry({ uri: 'file://a', mimeType: 'image/jpeg' })).toEqual({
        uri: 'file://a',
        fileName: 'evidence.jpg',
        mimeType: 'image/jpeg',
      });
    });

    it('normalizes a video asset without metadata', () => {
      expect(toMediaEntry({ uri: 'file://b.mp4' })).toEqual({
        uri: 'file://b.mp4',
        fileName: 'evidence.mp4',
        mimeType: 'video/mp4',
      });
    });
  });

  describe('compressImage', () => {
    it('downscales photos larger than the max width', async () => {
      jest.spyOn(Image, 'getSize').mockImplementation((_uri, ok) => ok(4000, 3000));
      manipulateAsync.mockResolvedValueOnce({ uri: 'file://compressed' });

      const result = await compressImage('file://raw', { fileName: 'raw.jpg' });

      expect(manipulateAsync).toHaveBeenCalledWith(
        'file://raw',
        [{ resize: { width: 1280 } }],
        { compress: 0.6, format: 'jpeg' },
      );
      expect(result).toEqual({
        uri: 'file://compressed',
        fileName: 'raw.jpg',
        mimeType: 'image/jpeg',
      });
    });

    it('re-encodes (does not upscale) smaller photos', async () => {
      jest.spyOn(Image, 'getSize').mockImplementation((_uri, ok) => ok(500, 300));
      manipulateAsync.mockResolvedValueOnce({ uri: 'file://compressed' });

      await compressImage('file://small');

      expect(manipulateAsync).toHaveBeenCalledWith('file://small', [], {
        compress: 0.6,
        format: 'jpeg',
      });
    });

    it('keeps the original untouched when compression fails', async () => {
      jest.spyOn(Image, 'getSize').mockImplementation((_uri, ok) => ok(800, 600));
      manipulateAsync.mockRejectedValueOnce(new Error('boom'));

      const result = await compressImage('file://raw');

      expect(result).toBeNull();
    });

    it('falls back to a plain re-encode when the size cannot be resolved', async () => {
      jest.spyOn(Image, 'getSize').mockImplementation((_uri, _ok, err) => err(new Error('nope')));
      manipulateAsync.mockResolvedValueOnce({ uri: 'file://compressed' });

      const result = await compressImage('file://raw');

      expect(manipulateAsync).toHaveBeenCalledWith('file://raw', [], {
        compress: 0.6,
        format: 'jpeg',
      });
      expect(result).toEqual({
        uri: 'file://compressed',
        fileName: 'evidence.jpg',
        mimeType: 'image/jpeg',
      });
    });
  });

  it('caps video duration at 60 seconds', () => {
    expect(MAX_VIDEO_SECONDS).toBe(60);
  });
});