import { useToast } from '@scality/core-ui';
import { coreUIAvailableThemes } from '@scality/core-ui/dist/style/theme';
import { render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from 'styled-components';

const PROBE_MESSAGE = 'toast-wirer-probe-message';

jest.mock('@tanstack/react-query-devtools', () => ({
  ReactQueryDevtools: () => null,
}));

const mockClientsSeenByPages: unknown[] = [];
jest.mock('../ZenkoUI', () => ({
  __esModule: true,
  default: () => {
    mockClientsSeenByPages.push(jest.requireActual('@tanstack/react-query').useQueryClient());
    return <div data-testid="zenko-ui" />;
  },
}));

jest.mock('../AuthLoadingProvider', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../ErrorProvider', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/AccessibleAccountsAdapterProvider', () => ({
  AccessibleAccountsAdapterProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/LocationsEndpointsAdapterProvider', () => ({
  LocationsEndpointsAdapterProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/ArtescaLibraryProvider', () => ({
  ArtescaLibraryProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/LocationAdapterProvider', () => ({
  LocationAdapterProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/MetricsAdapterProvider', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../next-architecture/ui/XCoreLibraryProvider', () => ({
  XCoreLibraryProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import FederableApp from '../FederableApp';
import { createQueryWrapper, createTestQueryClient } from '../utils/testQueryClient';

const dataBrowserLibrary = jest.requireMock('@scality/data-browser-library');
const moduleFederation = jest.requireMock('@scality/module-federation');
const ToastWirerProbe = () => {
  const { showToast } = useToast();
  useEffect(() => {
    showToast({ open: true, status: 'error', message: PROBE_MESSAGE });
  }, [showToast]);
  return <div data-testid="toast-wirer" />;
};

const theme = coreUIAvailableThemes.darkRebrand;

// The shell, or the standalone entry, provides the query client the app runs on.
function renderFederableApp(hostQueryClient = createTestQueryClient()) {
  const HostQueryClient = createQueryWrapper(hostQueryClient);
  return render(
    <ThemeProvider theme={theme}>
      <HostQueryClient>
        <MemoryRouter>
          <FederableApp shellHooks={{}} shellAlerts={{}} />
        </MemoryRouter>
      </HostQueryClient>
    </ThemeProvider>,
  );
}

describe('FederableApp', () => {
  beforeEach(() => {
    dataBrowserLibrary.ToastWirer = ToastWirerProbe;
    jest.spyOn(moduleFederation, 'useCurrentApp').mockReturnValue({ kind: 'zenko-ui' } as any);
  });

  it('renders the ToastWirer inside the core-ui ToastProvider', async () => {
    renderFederableApp();

    expect(await screen.findByText(PROBE_MESSAGE)).toBeInTheDocument();
  });

  it('runs the pages on the host query client, without a provider of its own', async () => {
    const hostQueryClient = createTestQueryClient();
    renderFederableApp(hostQueryClient);

    expect(await screen.findByTestId('zenko-ui')).toBeInTheDocument();
    expect(mockClientsSeenByPages[mockClientsSeenByPages.length - 1]).toBe(hostQueryClient);
  });
});
