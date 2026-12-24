import { ErrorPage500 } from '@scality/core-ui/dist/components/error-pages/ErrorPage500.component';
import * as ModuleFederation from '@scality/module-federation';
import { ErrorBoundary } from 'react-error-boundary';

export type NewCredentialsStatus = 'IDLE' | 'WAITING' | 'VALID' | 'INVALID' | 'ERROR';

/**
 * The library's mutation as this app uses it, typed by shape so it fits a library built on react-query 3
 * (`isLoading`) or on TanStack Query v5 (`isPending`): the library moves to v5 on its own release schedule.
 * Remove once the shared library hooks return v5 statuses (HD-4792, ARTESCA-18903).
 */
export type LibraryMutation<TVariables> = {
  mutate: (variables: TVariables, options?: { onSuccess?: () => void; onError?: (error: unknown) => void }) => void;
  status: string;
  isLoading?: boolean;
  isPending?: boolean;
  error?: unknown;
};

export type ArtescaLibraryHooks = {
  useArtescaPlusVeeamDefaultOrOpenMode: () => {
    artescaPlusVeeamDefaultOrOpenMode: 'default' | 'open' | null;
    artescaPlusVeeamDefaultOrOpenModeStatus: 'loading' | 'pending' | 'error' | 'success';
  };
  useIsVeeamCredentialsValid: () => {
    data: { isVeeamCredentialsValid: boolean } | undefined;
    isLoading: boolean;
    isError: boolean;
  };
  useChangeVeeamCredentials: (params: { onNewCredentialsValid: () => void }) => {
    changeCredentialsMutation: LibraryMutation<{ username: string; password: string }>;
    newCredentialsStatus: NewCredentialsStatus;
  };
  ARTESCA_PLUS_VEEAM_S3_ENDPOINT_NAME: string;
};
export const ARTESCA_LIBRARY_NOT_AVAILABLE = 'Artesca library is not available';

export const TOOLTIP_ARTESCA_PLUS_VEEAM_DEFAULT_MODE = `This action is disabled in the default ARTESCA + Veeam deployment due to enforced security settings. 
              Please refer to the documentation to enable this functionality.`;
export class ArtescaLibraryNotAvailable extends Error {
  constructor() {
    super(ARTESCA_LIBRARY_NOT_AVAILABLE);
  }
}
const artescaLibraryGlobal: { hooks: ArtescaLibraryHooks } = {
  hooks: undefined,
};

export function useArtescaLibrary() {
  if (artescaLibraryGlobal.hooks) {
    return artescaLibraryGlobal.hooks;
  }

  return new ArtescaLibraryNotAvailable();
}

const InternalArtescaLibraryProvider = ({
  moduleExports,
  children,
}: {
  moduleExports: Record<string, never>;
  children: React.ReactNode;
}) => {
  artescaLibraryGlobal.hooks = moduleExports['./hooks/artescaLibrary'];
  return <>{children}</>;
};

function ErrorFallback() {
  return <ErrorPage500 data-cy="sc-error-page500" locale={'en'} />;
}

export function ArtescaLibraryProvider({ children }: { children: React.ReactNode }) {
  const { useDeployedApps, useConfig } = ModuleFederation.useShellHooks();
  const instances = useDeployedApps({ kind: 'artesca-base-ui' });

  const artescaWebfinger = useConfig({
    configType: 'build',
    name: instances?.[0]?.name || '',
  });

  if (!instances.length) {
    return <>{children}</>;
  } else {
    const federatedImports = instances.map((instance) => {
      return {
        scope: artescaWebfinger.spec.hooks.artescaLibrary.scope,
        module: artescaWebfinger.spec.hooks.artescaLibrary.module,
        remoteEntryUrl: `${instance.url}${artescaWebfinger.spec.remoteEntryPath}?version=${instance.version}`,
      };
    });

    return (
      <ErrorBoundary FallbackComponent={ErrorFallback}>
        <ModuleFederation.ComponentWithFederatedImports
          componentWithInjectedImports={InternalArtescaLibraryProvider}
          renderOnError={<ErrorPage500 />}
          componentProps={{
            children,
          }}
          federatedImports={federatedImports}
        />
      </ErrorBoundary>
    );
  }
}
