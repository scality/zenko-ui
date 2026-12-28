import { act, render, screen, waitFor, renderHook } from '@testing-library/react';
import { useEffect } from 'react';
import { QueryClient } from 'react-query';
import { QueryClientProvider } from '../../QueryClientProvider';
import { MemoryRouter, Route, Routes, useNavigate, useParams } from 'react-router';
import { ThemeProvider } from 'styled-components';
import { coreUIAvailableThemes } from '@scality/core-ui/dist/style/theme';
import * as hooks from '../utils/hooks';
import STSClient from '../../js/STSClient';

const TEST_ROLE_ARN = 'arn:aws:iam::000000000000:role/scality-internal/storage-manager-role';

const MOCK_STS_CREDENTIALS = {
  Credentials: {
    AccessKeyId: 'ASIA_TEST_ACCESS_KEY',
    SecretAccessKey: 'test-secret-key',
    SessionToken: 'test-session-token',
    Expiration: new Date(Date.now() + 3600 * 1000),
  },
};

const mockAssumeRoleWithWebIdentity = jest.fn().mockResolvedValue(MOCK_STS_CREDENTIALS);

// Mock STSClient prototype method since the module is already cached
// from the global setup and jest.mock won't rebind existing imports.
jest
  .spyOn(STSClient.prototype, 'assumeRoleWithWebIdentity')
  .mockImplementation((...args) => mockAssumeRoleWithWebIdentity(...args));

jest.mock('../utils/localStorage', () => ({
  getRoleArnStored: jest.fn(() => ''),
  setRoleArnStored: jest.fn(),
}));

jest.mock('../utils', () => ({
  genClientEndpoint: jest.fn((endpoint: string) => endpoint),
  initializeAWSSigner: jest.fn(),
}));

jest.mock('../ISV/components/ISVSummary', () => ({
  DEFAULT_REGION: 'us-east-1',
}));

// Use jest.spyOn to replace useAccounts on the already-imported module.
// jest.mock('../utils/hooks') doesn't work because jestSetupAfterEnv.tsx
// transitively imports DataServiceRoleProvider, which imports hooks before
// our test-level mock can take effect.
jest.spyOn(hooks, 'useAccounts').mockReturnValue({
  accounts: [
    {
      Name: 'test-account',
      id: '000000000000',
      Roles: [
        {
          Name: 'storage-manager-role',
          Arn: TEST_ROLE_ARN,
        },
      ],
    },
  ],
} as any);

import DataServiceRoleProvider, { useDataServiceRole, useAssumedRole, useAssumeRoleQuery, useCurrentAccount, useSetAssumedRole, useSetAssumedRolePromise, _DataServiceRoleContext } from '../DataServiceRoleProvider';
import * as dataBrowserLibrary from '@scality/data-browser-library';
import { useConfig } from '../next-architecture/ui/ConfigProvider';

type DataBrowserProviderProps = React.ComponentProps<typeof dataBrowserLibrary.DataBrowserProvider>;

const theme = coreUIAvailableThemes.darkRebrand;

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <MemoryRouter>{children}</MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    );
  };
}

describe('DataServiceRoleProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAssumeRoleWithWebIdentity.mockResolvedValue(MOCK_STS_CREDENTIALS);
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [
        {
          Name: 'test-account',
          id: '000000000000',
          Roles: [
            {
              Name: 'storage-manager-role',
              Arn: TEST_ROLE_ARN,
            },
          ],
        },
      ],
    } as any);
  });

  it('renders children once credentials are available', async () => {
    const Wrapper = createWrapper();

    render(
      <Wrapper>
        <DataServiceRoleProvider>
          <div data-testid="child-content">Hello</div>
        </DataServiceRoleProvider>
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('child-content')).toBeInTheDocument();
    });
  });

  it('useDataServiceRole returns the correct roleArn', async () => {
    const Wrapper = createWrapper();

    function RoleConsumer() {
      const role = useDataServiceRole();
      return <div data-testid="role-arn">{role.roleArn}</div>;
    }

    render(
      <Wrapper>
        <DataServiceRoleProvider>
          <RoleConsumer />
        </DataServiceRoleProvider>
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('role-arn')).toHaveTextContent(TEST_ROLE_ARN);
    });
  });

  it('useAssumedRole returns credentials once they are available', async () => {
    const Wrapper = createWrapper();

    function AssumedRoleConsumer() {
      const assumedRole = useAssumedRole();
      if (!assumedRole) return <div data-testid="loading">Loading</div>;
      return <div data-testid="access-key">{assumedRole.Credentials?.AccessKeyId}</div>;
    }

    render(
      <Wrapper>
        <DataServiceRoleProvider>
          <AssumedRoleConsumer />
        </DataServiceRoleProvider>
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('access-key')).toHaveTextContent('ASIA_TEST_ACCESS_KEY');
    });
  });

  it('refreshes credentials on remount when they have expired', async () => {
    // Use a shared QueryClient so the cache persists across mounts.
    // Between mounts we invalidate the cache to simulate credentials
    // becoming stale, then verify refetchOnMount triggers a new STS call.
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    function SharedWrapper({ children }: { children: React.ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <ThemeProvider theme={theme}>
            <MemoryRouter>{children}</MemoryRouter>
          </ThemeProvider>
        </QueryClientProvider>
      );
    }

    // First mount — STS is called once
    const { unmount } = render(
      <SharedWrapper>
        <DataServiceRoleProvider>
          <div data-testid="child-content">Hello</div>
        </DataServiceRoleProvider>
      </SharedWrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('child-content')).toBeInTheDocument();
    });

    expect(mockAssumeRoleWithWebIdentity).toHaveBeenCalledTimes(1);
    unmount();

    // Mark cached queries as stale (simulates credentials aging past staleTime)
    queryClient.invalidateQueries(['assumeRole']);

    jest.clearAllMocks();
    mockAssumeRoleWithWebIdentity.mockResolvedValue(MOCK_STS_CREDENTIALS);
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [
        {
          Name: 'test-account',
          id: '000000000000',
          Roles: [{ Name: 'storage-manager-role', Arn: TEST_ROLE_ARN }],
        },
      ],
    } as any);

    // Second mount — stale cache + refetchOnMount: 'always' triggers a new STS call
    render(
      <SharedWrapper>
        <DataServiceRoleProvider>
          <div data-testid="child-content-2">Hello again</div>
        </DataServiceRoleProvider>
      </SharedWrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('child-content-2')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(mockAssumeRoleWithWebIdentity).toHaveBeenCalledTimes(1);
    });
  });

  it('S3 credential requests fail fast after a refresh error instead of retrying on every call', async () => {
    // Use near-expiry credentials so credentialProvider triggers a refresh
    const nearExpiryCredentials = {
      Credentials: {
        AccessKeyId: 'ASIA_NEAR_EXPIRY',
        SecretAccessKey: 'secret',
        SessionToken: 'session',
        Expiration: new Date(Date.now() + 60 * 1000), // expires in 1 min (within 2 min buffer)
      },
    };
    mockAssumeRoleWithWebIdentity.mockResolvedValue(nearExpiryCredentials);

    // @scality/data-browser-library is auto-mocked in jestSetupAfterEnv.tsx.
    // DataBrowserProvider is a named export (not a jest.fn), so we swap it via
    // Object.defineProperty and restore it at the end to avoid bleeding into
    // later tests in this file.
    const originalDataBrowserProvider = dataBrowserLibrary.DataBrowserProvider;
    let capturedGetS3Config: (() => any) | null = null;
    const captureImpl = jest.fn(({ getS3Config, children }: any) => {
      capturedGetS3Config = getS3Config;
      return <>{children}</>;
    });
    Object.defineProperty(dataBrowserLibrary, 'DataBrowserProvider', {
      value: captureImpl,
      writable: true,
      configurable: true,
    });

    try {
      const Wrapper = createWrapper();

      render(
        <Wrapper>
          <DataServiceRoleProvider>
            <div data-testid="child-content">Hello</div>
          </DataServiceRoleProvider>
        </Wrapper>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('child-content')).toBeInTheDocument();
      });

      expect(capturedGetS3Config).not.toBeNull();

      const s3Config = capturedGetS3Config!();
      const credentialProvider = s3Config.credentials;

      const stsError = new Error('403 Forbidden');
      mockAssumeRoleWithWebIdentity.mockRejectedValue(stsError);

      // credentialProvider detects near-expiry and calls react-query's refetch().
      // The .then() handler checks result.isError and throws, which is caught
      // and re-thrown by .catch(). The error propagates to the caller.
      await expect(credentialProvider()).rejects.toThrow('403 Forbidden');
      expect(mockAssumeRoleWithWebIdentity).toHaveBeenCalledTimes(2);

      // A second call inside the cooldown window must NOT hit STS again —
      // it fast-fails with the cached error.
      await expect(credentialProvider()).rejects.toThrow('403 Forbidden');
      expect(mockAssumeRoleWithWebIdentity).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(dataBrowserLibrary, 'DataBrowserProvider', {
        value: originalDataBrowserProvider,
        writable: true,
        configurable: true,
      });
    }
  });

  describe('S3 config handed to the data browser', () => {
    const renderAndCaptureS3Config = async () => {
      const originalDataBrowserProvider = dataBrowserLibrary.DataBrowserProvider;
      let capturedGetS3Config: DataBrowserProviderProps['getS3Config'];
      Object.defineProperty(dataBrowserLibrary, 'DataBrowserProvider', {
        value: ({ getS3Config, children }: DataBrowserProviderProps) => {
          capturedGetS3Config = getS3Config;
          return <>{children}</>;
        },
        writable: true,
        configurable: true,
      });

      try {
        const Wrapper = createWrapper();
        render(
          <Wrapper>
            <DataServiceRoleProvider>
              <div data-testid="child-content">Hello</div>
            </DataServiceRoleProvider>
          </Wrapper>,
        );
        await waitFor(() => {
          expect(screen.getByTestId('child-content')).toBeInTheDocument();
        });
        if (!capturedGetS3Config) throw new Error('DataBrowserProvider did not receive getS3Config');
        return capturedGetS3Config();
      } finally {
        Object.defineProperty(dataBrowserLibrary, 'DataBrowserProvider', {
          value: originalDataBrowserProvider,
          writable: true,
          configurable: true,
        });
      }
    };

    it('signs pre-signed URLs against the public S3 endpoint when one is configured', async () => {
      const defaultConfig = jest.mocked(useConfig)();
      jest.mocked(useConfig).mockReturnValue({ ...defaultConfig, s3PublicEndpoint: 'https://s3.example.com' });

      try {
        const s3Config = await renderAndCaptureS3Config();

        expect(s3Config.publicEndpoint).toBe('https://s3.example.com');
      } finally {
        jest.mocked(useConfig).mockImplementation(() => defaultConfig);
      }
    });

    it('keeps pre-signed URLs on the proxy when no public S3 endpoint is configured', async () => {
      const s3Config = await renderAndCaptureS3Config();

      expect(s3Config.publicEndpoint).toBeUndefined();
      expect(s3Config.proxy).toMatchObject({ enabled: true });
    });
  });

  it('credentials are configured to auto-refresh before expiry', () => {
    const Wrapper = createWrapper();

    const { result } = renderHook(() => useAssumeRoleQuery(), { wrapper: Wrapper });

    const queryConfig = result.current.getQuery(TEST_ROLE_ARN);

    expect(queryConfig).toMatchObject({
      refetchOnMount: 'always',
      refetchInterval: expect.any(Number),
      enabled: true,
    });
    expect(queryConfig.refetchInterval).toBeGreaterThan(0);
  });

  it('blocks content from rendering when navigating directly to an account URL before accounts have loaded', async () => {
    // When navigating directly to an account URL, accounts may not have loaded yet.
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [],
    } as any);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={['/accounts/my-account/details']}>
            <Routes>
              <Route
                path="/accounts/:accountName/details"
                element={
                  <DataServiceRoleProvider>
                    <div data-testid="child-content">Children</div>
                  </DataServiceRoleProvider>
                }
              />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(screen.queryByTestId('child-content')).not.toBeInTheDocument();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });
});

describe('switching accounts', () => {
  const ID_A = '000000000001';
  const ID_B = '000000000002';
  const ID_C = '000000000003';
  const ID_NEW = '000000000004';
  const managerRole = (accountId: string) => `arn:aws:iam::${accountId}:role/scality-internal/storage-manager-role`;
  const consumerRole = (accountId: string) => `arn:aws:iam::${accountId}:role/scality-internal/data-consumer-role`;

  // One entry per render: account in the URL, role, and account the credentials belong to.
  let renders: string[] = [];
  const pageOf = (accountName: string, roleArn: string, credentialsOf: string) =>
    `${accountName} | ${roleArn} | ${credentialsOf}`;
  const rendersOf = (accountName: string) => new Set(renders.filter((page) => page.startsWith(accountName)));

  const AccountPage = () => {
    const { accountName } = useParams();
    const { roleArn } = useDataServiceRole();
    const credentialsOf = useAssumedRole()?.Credentials?.AccessKeyId ?? 'nobody';
    const page = pageOf(accountName ?? '', roleArn, credentialsOf);
    renders.push(page);

    const setRolePromise = useSetAssumedRolePromise();
    const navigate = useNavigate();
    // Same sequence as the role selector modal.
    const switchTo = (accountName: string, roleArn: string) => () => {
      setRolePromise({ roleArn }).catch(() => {});
      navigate(`/accounts/${accountName}/buckets`);
    };
    return (
      <>
        <div data-testid="page">{page}</div>
        <button type="button" onClick={switchTo('account-a', consumerRole(ID_A))}>switch to A as consumer</button>
        <button type="button" onClick={switchTo('account-b', consumerRole(ID_B))}>switch to B as consumer</button>
        <button type="button" onClick={switchTo('account-c', consumerRole(ID_C))}>switch to C as consumer</button>
      </>
    );
  };

  const AccountList = () => {
    const setRole = useSetAssumedRole();
    const navigate = useNavigate();
    const open = (accountName: string, roleArn: string) => () => {
      setRole({ roleArn });
      navigate(`/accounts/${accountName}/buckets`);
    };
    return (
      <>
        <button type="button" onClick={open('account-b', managerRole(ID_B))}>open B</button>
        <button type="button" onClick={open('account-b', consumerRole(ID_B))}>open B as consumer</button>
        <button type="button" onClick={open('new-account', managerRole(ID_NEW))}>open new account</button>
      </>
    );
  };

  const Navigation = () => {
    const navigate = useNavigate();
    return (
      <>
        <button type="button" onClick={() => navigate('/accounts')}>accounts</button>
        <button type="button" onClick={() => navigate(-2)}>back to A</button>
        <button type="button" onClick={() => navigate(-1)}>back</button>
        <button type="button" onClick={() => navigate(1)}>forward</button>
      </>
    );
  };

  const click = (name: string) => act(async () => screen.getByText(name).click());

  const renderAccountA = async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={['/accounts/account-a/buckets']}>
            <Navigation />
            <Routes>
              <Route
                path="accounts/:accountName/buckets"
                element={
                  <DataServiceRoleProvider>
                    <AccountPage />
                  </DataServiceRoleProvider>
                }
              />
              <Route
                path="accounts"
                element={
                  <DataServiceRoleProvider>
                    <AccountList />
                  </DataServiceRoleProvider>
                }
              />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('page')).toHaveTextContent(pageOf('account-a', managerRole(ID_A), ID_A)),
    );
    renders = [];
  };

  const assumeRole = async ({ roleArn }: { roleArn: string }) => ({
    Credentials: {
      ...MOCK_STS_CREDENTIALS.Credentials,
      AccessKeyId: hooks.regexArn.exec(roleArn)?.groups?.account_id,
    },
  });

  beforeEach(() => {
    renders = [];
    mockAssumeRoleWithWebIdentity.mockImplementation(assumeRole);
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [
        { Name: 'account-a', id: ID_A, Roles: [{ Name: 'storage-manager-role', Arn: managerRole(ID_A) }] },
        { Name: 'account-b', id: ID_B, Roles: [{ Name: 'storage-manager-role', Arn: managerRole(ID_B) }] },
        { Name: 'account-c', id: ID_C, Roles: [{ Name: 'storage-manager-role', Arn: managerRole(ID_C) }] },
      ],
    } as any);
  });

  it('does not render the page of the new account before its credentials are available', async () => {
    await renderAccountA();
    let answer = () => {};
    mockAssumeRoleWithWebIdentity.mockImplementation(async (params) => {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return assumeRole(params);
    });

    await click('accounts');
    await click('open B');
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(renders).toEqual([]);

    await act(async () => answer());
    await waitFor(() => expect(screen.getByTestId('page')).toBeInTheDocument());
    expect(new Set(renders)).toEqual(new Set([pageOf('account-b', managerRole(ID_B), ID_B)]));
  });

  it('follows the account in the URL when going back to the previous account', async () => {
    await renderAccountA();
    await click('accounts');
    await click('open B');
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-b'));
    renders = [];

    await click('back to A');
    await waitFor(() => expect(screen.getByTestId('page')).toBeInTheDocument());
    expect(new Set(renders)).toEqual(new Set([pageOf('account-a', managerRole(ID_A), ID_A)]));
  });

  it('leaves the loader without the credentials of the previous account when AssumeRole fails', async () => {
    await renderAccountA();
    mockAssumeRoleWithWebIdentity.mockRejectedValue(new Error('403 Forbidden'));

    await click('accounts');
    await click('open B');
    await waitFor(() => expect(screen.getByTestId('page')).toBeInTheDocument());
    expect(new Set(renders)).toEqual(new Set([pageOf('account-b', managerRole(ID_B), 'nobody')]));
  });

  it.each([
    ['another role of the account', 'open B as consumer', pageOf('account-b', consumerRole(ID_B), ID_B)],
    ['the role of an account not listed yet', 'open new account', pageOf('new-account', managerRole(ID_NEW), ID_NEW)],
  ])('keeps %s when it was set explicitly', async (_, button, expectedPage) => {
    await renderAccountA();
    await click('accounts');
    await click(button);
    await waitFor(() => expect(screen.getByTestId('page')).toBeInTheDocument());
    expect(new Set(renders)).toEqual(new Set([expectedPage]));
  });

  it('renders the new account only with the role picked in the role selector', async () => {
    await renderAccountA();
    let answer = () => {};
    mockAssumeRoleWithWebIdentity.mockImplementation(async (params) => {
      if (params.roleArn === consumerRole(ID_B)) {
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
      }
      return assumeRole(params);
    });

    await click('switch to B as consumer');
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(rendersOf('account-b')).toEqual(new Set());

    await act(async () => answer());
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-b'));
    expect(rendersOf('account-b')).toEqual(new Set([pageOf('account-b', consumerRole(ID_B), ID_B)]));
  });

  it('falls back to the default role of the new account when the picked role is refused', async () => {
    await renderAccountA();
    mockAssumeRoleWithWebIdentity.mockImplementation(async (params) => {
      if (params.roleArn === consumerRole(ID_B)) throw new Error('403 Forbidden');
      return assumeRole(params);
    });

    await click('switch to B as consumer');
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-b'));
    expect(rendersOf('account-b')).toEqual(new Set([pageOf('account-b', managerRole(ID_B), ID_B)]));
  });

  it('uses the default role when the user comes back to an account whose role was picked in the role selector', async () => {
    await renderAccountA();
    await click('switch to B as consumer');
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-b'));
    await click('back');
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-a'));

    await click('forward');
    await waitFor(() =>
      expect(screen.getByTestId('page')).toHaveTextContent(pageOf('account-b', managerRole(ID_B), ID_B)),
    );
  });

  describe('when the user leaves the new account before its picked role is answered', () => {
    let answers: Record<string, { accept: () => void; refuse: () => void }> = {};
    const answer = (roleArn: string, reply: 'accept' | 'refuse' = 'accept') =>
      act(async () => answers[roleArn][reply]());

    beforeEach(() => {
      answers = {};
      mockAssumeRoleWithWebIdentity.mockImplementation(async (params) => {
        if (params.roleArn.endsWith('data-consumer-role')) {
          await new Promise<void>((resolve, reject) => {
            answers[params.roleArn] = { accept: resolve, refuse: () => reject(new Error('403 Forbidden')) };
          });
        }
        return assumeRole(params);
      });
    });

    it.each(['accept', 'refuse'] as const)('waits for the last picked role (earlier one: %s)', async (reply) => {
      await renderAccountA();
      await click('switch to B as consumer');
      await click('back');
      await click('switch to C as consumer');

      await answer(consumerRole(ID_B), reply);
      expect(rendersOf('account-c')).toEqual(new Set());

      await answer(consumerRole(ID_C));
      expect(rendersOf('account-c')).toEqual(new Set([pageOf('account-c', consumerRole(ID_C), ID_C)]));
    });

    it('keeps the last picked role when the earlier one is answered after it', async () => {
      await renderAccountA();
      await click('switch to B as consumer');
      await click('back');
      await click('switch to C as consumer');

      await answer(consumerRole(ID_C));
      await answer(consumerRole(ID_B));
      expect(screen.getByTestId('page')).toHaveTextContent('account-c');
      expect(rendersOf('account-c')).toEqual(new Set([pageOf('account-c', consumerRole(ID_C), ID_C)]));
    });

    it('keeps the page and the role of the account the user came back to', async () => {
      await renderAccountA();
      await click('switch to A as consumer');
      await answer(consumerRole(ID_A));
      await click('switch to B as consumer');
      await click('back');
      const page = screen.getByTestId('page');

      await answer(consumerRole(ID_B));
      expect(screen.getByTestId('page')).toBe(page);
      expect(page).toHaveTextContent(pageOf('account-a', consumerRole(ID_A), ID_A));
    });

    it('keeps the role of the account opened from the account list afterwards', async () => {
      await renderAccountA();
      await click('switch to B as consumer');
      await click('accounts');
      await click('open B');
      await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-b'));

      await answer(consumerRole(ID_B));
      expect(rendersOf('account-b')).toEqual(new Set([pageOf('account-b', managerRole(ID_B), ID_B)]));
    });

    it('loads the account again after its role was replaced from the account list', async () => {
      await renderAccountA();
      await click('switch to B as consumer');
      await click('accounts');
      await click('open B');
      await click('back');
      await click('back');
      await click('back');
      await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('account-a'));

      await click('forward');
      await waitFor(() =>
        expect(screen.getByTestId('page')).toHaveTextContent(pageOf('account-b', managerRole(ID_B), ID_B)),
      );
    });
  });

  it('keeps the inline form mounted when the user selects an account other than the one in the URL', async () => {
    const onMount = jest.fn();
    const InlineForm = () => {
      const setRole = useSetAssumedRole();
      const { roleArn } = useDataServiceRole();
      useEffect(() => {
        onMount();
      }, []);
      return <button type="button" onClick={() => setRole({ roleArn: managerRole(ID_B) })}>{roleArn}</button>;
    };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ThemeProvider theme={theme}>
          <MemoryRouter initialEntries={['/accounts/account-a']}>
            <Routes>
              <Route
                path="accounts/:accountName"
                element={
                  <DataServiceRoleProvider inlineLoader>
                    <InlineForm />
                  </DataServiceRoleProvider>
                }
              />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText(managerRole(ID_A))).toBeInTheDocument());

    await click(managerRole(ID_A));
    await waitFor(() => expect(screen.getByText(managerRole(ID_B))).toBeInTheDocument());
    expect(onMount).toHaveBeenCalledTimes(1);
  });
});

describe('useCurrentAccount', () => {
  const TEST_ACCOUNT = {
    Name: 'test-account',
    id: '000000000000',
    Roles: [{ Name: 'storage-manager-role', Arn: TEST_ROLE_ARN }],
  };

  const OTHER_ACCOUNT = {
    Name: 'other-account',
    id: '111111111111',
    Roles: [{ Name: 'storage-manager-role', Arn: 'arn:aws:iam::111111111111:role/scality-internal/storage-manager-role' }],
  };

  function createCurrentAccountWrapper({
    roleArn,
    accountNameInUrl,
  }: {
    roleArn: string;
    accountNameInUrl?: string;
  }) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const initialEntry = accountNameInUrl ? `/accounts/${accountNameInUrl}/details` : '/';
    const routePath = accountNameInUrl ? '/accounts/:accountName/details' : '/';

    return function Wrapper({ children }: { children: React.ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <ThemeProvider theme={theme}>
            <MemoryRouter initialEntries={[initialEntry]}>
              <_DataServiceRoleContext.Provider
                value={{
                  role: { roleArn },
                  setRole: jest.fn(),
                  setRolePromise: jest.fn() as any,
                  assumedRole: undefined,
                }}
              >
                <Routes>
                  <Route path={routePath} element={<>{children}</>} />
                </Routes>
              </_DataServiceRoleContext.Provider>
            </MemoryRouter>
          </ThemeProvider>
        </QueryClientProvider>
      );
    };
  }

  beforeEach(() => {
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [TEST_ACCOUNT, OTHER_ACCOUNT],
    } as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns the roleArn-derived account when both roleArn and URL accountName are present', () => {
    const Wrapper = createCurrentAccountWrapper({
      roleArn: TEST_ROLE_ARN,
      accountNameInUrl: 'other-account',
    });

    const { result } = renderHook(() => useCurrentAccount(), { wrapper: Wrapper });

    expect(result.current.account).toBeDefined();
    expect(result.current.account?.id).toBe('000000000000');
    expect(result.current.account?.Name).toBe('test-account');
  });

  it('falls back to URL accountName when roleArn is absent', () => {
    const Wrapper = createCurrentAccountWrapper({
      roleArn: '',
      accountNameInUrl: 'other-account',
    });

    const { result } = renderHook(() => useCurrentAccount(), { wrapper: Wrapper });

    expect(result.current.account).toBeDefined();
    expect(result.current.account?.id).toBe('111111111111');
    expect(result.current.account?.Name).toBe('other-account');
  });

  it('returns undefined when neither roleArn nor URL accountName is present', () => {
    jest.spyOn(hooks, 'useAccounts').mockReturnValue({
      accounts: [],
    } as any);

    const Wrapper = createCurrentAccountWrapper({
      roleArn: '',
    });

    const { result } = renderHook(() => useCurrentAccount(), { wrapper: Wrapper });

    expect(result.current.account).toBeUndefined();
  });
});
