import { ToastProvider } from '@scality/core-ui';
import { ToastWirer } from '@scality/data-browser-library';
import { ShellHooksProvider, useBasenameRelativeNavigate, useCurrentApp } from '@scality/module-federation';
import type { ReactNode } from 'react';
import { Component, useEffect } from 'react';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import AuthLoadingProvider from './AuthLoadingProvider';
import { DataBrowserMutationErrorToast } from './databrowser/DataBrowserMutationErrorToast';
import ErrorProvider from './ErrorProvider';
import { AccessibleAccountsAdapterProvider } from './next-architecture/ui/AccessibleAccountsAdapterProvider';
import { LocationsEndpointsAdapterProvider } from './next-architecture/ui/LocationsEndpointsAdapterProvider';
import { ArtescaLibraryProvider } from './next-architecture/ui/ArtescaLibraryProvider';
import { LocationAdapterProvider } from './next-architecture/ui/LocationAdapterProvider';
import MetricsAdapterProvider from './next-architecture/ui/MetricsAdapterProvider';
import { XCoreLibraryProvider } from './next-architecture/ui/XCoreLibraryProvider';
import ZenkoUI from './ZenkoUI';

const HistoryPushEventListener = () => {
  const navigate = useBasenameRelativeNavigate();
  useEffect(() => {
    const listener = (event: CustomEvent) => {
      const path = event.detail.path;
      navigate(path);
    };
    window.addEventListener('HistoryPushEvent', listener);

    return () => {
      window.removeEventListener('HistoryPushEvent', listener);
    };
  }, [navigate]);

  return <></>;
};

// This component prevent the app to be rendered if the current app is not a zenko-ui
// This happens when the app is in transition to another app
const ZenkoUIGuard = ({ children }: { children: ReactNode }) => {
  const { kind } = useCurrentApp();

  if (kind !== 'zenko-ui') {
    return null;
  }
  return <>{children}</>;
};

class ToastWirerBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('ToastWirer failed to render', error);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const FederableApp = (props) => {
  return (
    <ShellHooksProvider shellHooks={props.shellHooks} shellAlerts={props.shellAlerts}>
      <XCoreLibraryProvider>
        <ArtescaLibraryProvider>
          <HistoryPushEventListener />
          <ZenkoUIGuard>
            <LocationsEndpointsAdapterProvider>
              <LocationAdapterProvider>
                <AccessibleAccountsAdapterProvider>
                  <MetricsAdapterProvider>
                    <ToastProvider>
                      <ToastWirerBoundary>
                        <ToastWirer />
                      </ToastWirerBoundary>
                      <DataBrowserMutationErrorToast />
                      <ErrorProvider>
                        <AuthLoadingProvider>
                          <ZenkoUI />
                        </AuthLoadingProvider>
                      </ErrorProvider>
                    </ToastProvider>
                    <ReactQueryDevtools initialIsOpen={false} />
                  </MetricsAdapterProvider>
                </AccessibleAccountsAdapterProvider>
              </LocationAdapterProvider>
            </LocationsEndpointsAdapterProvider>
          </ZenkoUIGuard>
        </ArtescaLibraryProvider>
      </XCoreLibraryProvider>
    </ShellHooksProvider>
  );
};

export default FederableApp;
