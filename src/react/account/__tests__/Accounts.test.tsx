import { screen, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import {
  getConfigOverlay,
  getStorageConsumptionMetricsHandlers,
  INSTANCE_ID,
  USERS,
} from '../../../js/mock/managementClientMSWHandlers';
import { useConfig } from '../../next-architecture/ui/ConfigProvider';
import {
  defaultUserData,
  FAKE_TOKEN,
  mockOffsetSize,
  mockShellHooks,
  mockUserGroups,
  queryClient,
  renderWithRouterMatch,
  resetUserGroups,
  TEST_API_BASE_URL,
  testRender,
  WrapperAsStorageManager,
  zenkoUITestConfig,
} from '../../utils/testUtil';
import Accounts from '../Accounts';

const TEST_ACCOUNT = USERS.find((user) => user.id === '064609833007')?.userName ?? '';
const TEST_ACCOUNT_CREATION_DATE = USERS.find((user) => user.id === '064609833007')?.createDate ?? '';
const NO_ACCOUNT_MESSAGE = "You don't have any account yet.";

const useAuth = mockShellHooks.useAuth;

const mockUseConfig = useConfig as jest.MockedFunction<typeof useConfig>;
const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const server = setupServer(
  rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) => {
    return res(
      ctx.json({
        IsTruncated: false,
        Accounts: [
          {
            Name: TEST_ACCOUNT,
            CreationDate: TEST_ACCOUNT_CREATION_DATE,
            Roles: [
              {
                Name: 'storage-manager-role',
                Arn: 'arn:aws:iam::064609833007:role/scality-internal/storage-manager-role',
              },
            ],
          },
        ],
      }),
    );
  }),
  getConfigOverlay(TEST_API_BASE_URL, INSTANCE_ID),
  ...getStorageConsumptionMetricsHandlers(zenkoUITestConfig.managementEndpoint, INSTANCE_ID),
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  mockOffsetSize(200, 100);
});
afterEach(() => {
  server.resetHandlers();
  resetUserGroups();
});
afterAll(() => server.close());

describe('Accounts', () => {
  const selectors = {
    createAccountButton: () => screen.queryByRole('button', { name: /Create Account/i }),
    startISVConfgurationButton: () => screen.queryByRole('button', { name: /Start ISV Connector/i }),
  };

  it('should list accounts on which user can assume a role', async () => {
    //E
    renderWithRouterMatch(<Accounts />);

    //V
    //Wait for account to be loaded
    await waitFor(() => screen.getByText(TEST_ACCOUNT));

    expect(screen.getByText(TEST_ACCOUNT)).toBeInTheDocument();

    expect(screen.getByText('2022-03-18 12:51:44')).toBeInTheDocument();
  });

  it('should list accounts display an error when retrieval of accounts failed', async () => {
    //S
    server.use(rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) => res(ctx.status(500, 'error'))));
    //E
    testRender(<Accounts />);
    //V

    //Wait for error
    await waitFor(() => screen.getByText(/The server is temporarily unavailable./i));

    expect(screen.getByText('The server is temporarily unavailable.')).toBeInTheDocument();
  });

  it('should handle token expired errror correctly', async () => {
    //S
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) =>
        res(
          ctx.status(400),
          ctx.xml(`<ErrorResponse xmlns="https://iam.amazonaws.com/doc/2010-05-08/">
          <Error>
              <Code>ExpiredToken</Code>
              <Message>The provided token has expired.</Message>
          </Error>
          <RequestId>489bb474e54ea9c60e35</RequestId>
      </ErrorResponse>
      `),
        ),
      ),
    );
    //E
    testRender(<Accounts />);
    //V

    //Wait for error
    await waitFor(() => screen.getByText(/The provided token has expired./i));

    expect(screen.getByText(/The provided token has expired./i)).toBeInTheDocument();
  });

  it('should not let the user click on account when no storage manager or storage account owner role can be assumed', async () => {
    //S
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) =>
        res(
          ctx.json({
            IsTruncated: false,
            Accounts: [
              {
                Name: TEST_ACCOUNT,
                CreationDate: TEST_ACCOUNT_CREATION_DATE,
                Roles: [
                  {
                    Name: 'another-role',
                    Arn: 'arn:aws:iam::064609833007:role/another-role',
                  },
                ],
              },
            ],
          }),
        ),
      ),
      getConfigOverlay(TEST_API_BASE_URL, 'xyz-instance-id'),
    );

    //E
    renderWithRouterMatch(<Accounts />);
    //V
    //Wait for account to be loaded
    await waitFor(() => screen.getByText(TEST_ACCOUNT));

    expect(
      screen.queryAllByRole('link', {
        name: new RegExp(TEST_ACCOUNT, 'i'),
      }),
    ).toHaveLength(0);
  });

  it('should be able to click on the account have is StorageAccountOwner or StorageManager', async () => {
    //S
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) =>
        res(
          ctx.json({
            IsTruncated: false,
            Accounts: [
              {
                Name: TEST_ACCOUNT,
                CreationDate: TEST_ACCOUNT_CREATION_DATE,
                Roles: [
                  {
                    Name: 'storage-manager-role',
                    Arn: 'arn:aws:iam::064609833007:role/scality-internal/storage-manager-role',
                  },
                ],
              },
            ],
          }),
        ),
      ),
      getConfigOverlay(TEST_API_BASE_URL, 'xyz-instance-id'),
    );

    //E
    renderWithRouterMatch(<Accounts />);

    await waitFor(() => screen.getByText(TEST_ACCOUNT));

    //V
    expect(
      screen.queryAllByRole('link', {
        name: new RegExp(TEST_ACCOUNT, 'i'),
      }),
    ).toHaveLength(1);
  });

  it('should display Create Account Button for Storage Manager', async () => {
    //E
    testRender(
      <WrapperAsStorageManager isStorageManager={true}>
        <Accounts />
      </WrapperAsStorageManager>,
    );
    //V
    //Wait for account to be loaded
    await waitFor(() => screen.getByText(TEST_ACCOUNT));

    expect(selectors.createAccountButton()).toBeInTheDocument();
    expect(selectors.startISVConfgurationButton()).toBeInTheDocument();
  });

  it('should display the Data Used of each account for a Storage Usage Reporter', async () => {
    //S
    queryClient.clear();
    mockUserGroups(['StorageUsageReporter']);
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (_req, res, ctx) =>
        res(
          ctx.json({
            IsTruncated: false,
            Accounts: [
              {
                Name: TEST_ACCOUNT,
                CreationDate: TEST_ACCOUNT_CREATION_DATE,
                Roles: [
                  {
                    Name: 'storage-usage-consumer-role',
                    Arn: 'arn:aws:iam::064609833007:role/scality-internal/storage-usage-consumer-role',
                  },
                ],
              },
            ],
          }),
        ),
      ),
      rest.get(`${TEST_API_BASE_URL}/api/v1/instance/${INSTANCE_ID}/reporting/usage`, (_req, res, ctx) =>
        res(
          ctx.json({
            accounts: { [TEST_ACCOUNT]: { 'us-east-1': { bytesTotal: 3072 } } },
            isTruncated: false,
            marker: null,
          }),
        ),
      ),
    );
    //E
    renderWithRouterMatch(<Accounts />);
    //V
    await waitFor(
      () => expect(screen.getByRole('row', { name: new RegExp(TEST_ACCOUNT) })).toHaveTextContent(/3.00 KiB/),
      { timeout: 5000 },
    );
    expect(screen.getByRole('columnheader', { name: /Data Used/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: TEST_ACCOUNT })).not.toBeInTheDocument();
    expect(selectors.createAccountButton()).not.toBeInTheDocument();
  });

  it('should hide Create Account Button for Storage Account Owner', async () => {
    mockUseAuth.mockImplementation(() => {
      return {
        userData: defaultUserData,
        getToken: async () => FAKE_TOKEN,
      };
    });
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) => {
        return res(
          ctx.json({
            IsTruncated: false,
            Accounts: [
              {
                Name: TEST_ACCOUNT,
                CreationDate: TEST_ACCOUNT_CREATION_DATE,
                Roles: [
                  {
                    Name: 'storage-account-owner-role',
                    Arn: 'arn:aws:iam::064609833007:role/scality-internal/storage-account-owner-role',
                  },
                ],
              },
            ],
          }),
        );
      }),
    );

    renderWithRouterMatch(<Accounts />);
    //V
    //Wait for account to be loaded
    await waitFor(() => screen.getByText(TEST_ACCOUNT));
    expect(selectors.createAccountButton()).not.toBeInTheDocument();
    expect(selectors.startISVConfgurationButton()).not.toBeInTheDocument();
  });

  it('should display ISV Configuration for Storage Manager when there are no accounts', async () => {
    // S
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) =>
        res(
          ctx.json({
            IsTruncated: false,
            Accounts: [],
          }),
        ),
      ),
    );

    mockUseConfig.mockImplementation(() => {
      return {
        ...zenkoUITestConfig,
        iamInternalFQDN: TEST_API_BASE_URL,
        s3InternalFQDN: TEST_API_BASE_URL,
        basePath: '',
      };
    });

    mockUseAuth.mockImplementation(() => {
      return {
        userData: {
          ...defaultUserData,
          roles: ['StorageManager'],
          groups: ['user', 'StorageManager'],
        },
        getToken: async () => FAKE_TOKEN,
      };
    });

    //E
    testRender(
      <WrapperAsStorageManager isStorageManager>
        <Accounts />
      </WrapperAsStorageManager>,
    );

    //V
    await waitFor(() => screen.getByText(NO_ACCOUNT_MESSAGE));

    expect(selectors.createAccountButton()).toBeInTheDocument();
    expect(selectors.startISVConfgurationButton()).toBeInTheDocument();
  });
});
