import { renderHook } from '@testing-library/react';
import { useArtescaLibrary } from '../../next-architecture/ui/ArtescaLibraryProvider';
import { useArtescaPlusVeeamMode } from '../hooks';

jest.mock('../../next-architecture/ui/ArtescaLibraryProvider', () => ({
  ...jest.requireActual('../../next-architecture/ui/ArtescaLibraryProvider'),
  useArtescaLibrary: jest.fn(),
}));

const libraryReporting = (status: string) => ({
  useArtescaPlusVeeamDefaultOrOpenMode: () => ({
    artescaPlusVeeamDefaultOrOpenMode: null,
    artescaPlusVeeamDefaultOrOpenModeStatus: status,
  }),
  ARTESCA_PLUS_VEEAM_S3_ENDPOINT_NAME: 'endpoint',
});

describe('useArtescaPlusVeeamMode', () => {
  it.each([
    ['loading', 'loading'],
    ['pending', 'loading'],
    ['success', 'success'],
    ['error', 'error'],
  ])('reads a library status %s as %s', (libraryStatus, expected) => {
    (useArtescaLibrary as jest.Mock).mockReturnValue(libraryReporting(libraryStatus));

    const { result } = renderHook(() => useArtescaPlusVeeamMode());

    expect(result.current.artescaPlusVeeamDefaultOrOpenModeStatus).toBe(expected);
  });
});
