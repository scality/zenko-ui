import type { ReactNode } from 'react';
import { QueryClient } from 'react-query';
import { QueryClientProvider } from '../../QueryClientProvider';

/** Tests assert error states, so nothing retries. */
export const createTestQueryClient = (config: ConstructorParameters<typeof QueryClient>[0] = {}) =>
  new QueryClient({
    ...config,
    defaultOptions: {
      ...config.defaultOptions,
      queries: { retry: false, ...config.defaultOptions?.queries },
      mutations: { retry: false, ...config.defaultOptions?.mutations },
    },
  });

export const QueryClientTestProvider = ({ client, children }: { client: QueryClient; children?: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

/** A `renderHook` / `render` wrapper around one client, a fresh one unless given. */
export const createQueryWrapper = (client: QueryClient = createTestQueryClient()) => {
  const QueryWrapper = ({ children }: { children?: ReactNode }) => (
    <QueryClientTestProvider client={client}>{children}</QueryClientTestProvider>
  );
  return QueryWrapper;
};
