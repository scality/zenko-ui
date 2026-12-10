import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import IAMClient from '../../../js/IAMClient';
import * as IAMProviderModule from '../../IAMProvider';
import { mockOffsetSize, queryClient, TEST_API_BASE_URL, testRender } from '../../utils/testUtil';
import AccountUserAccessKeys from '../AccountUserAccessKeys';

// testRender's providers call STS (GetRolesForWebIdentity) on mount; these tests do not need its answer.
const server = setupServer(rest.post(`${TEST_API_BASE_URL}/`, (_req, res, ctx) => res(ctx.status(500, 'error'))));

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  mockOffsetSize(200, 100);
});
afterEach(() => {
  server.resetHandlers();
  jest.restoreAllMocks();
});
afterAll(() => server.close());

describe('AccountUserAccessKeys', () => {
  it('refreshes the access keys once one is deactivated', async () => {
    server.use(
      rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) =>
        new URLSearchParams(req.body as string).get('Action') === 'ListAccessKeys'
          ? res(
              ctx.xml(`<ListAccessKeysResponse><ListAccessKeysResult><AccessKeyMetadata><member>
                <AccessKeyId>AKIAEXAMPLE</AccessKeyId><Status>Active</Status><CreateDate>2022-03-02T08:35:24Z</CreateDate>
              </member></AccessKeyMetadata><IsTruncated>false</IsTruncated></ListAccessKeysResult></ListAccessKeysResponse>`),
            )
          : res(ctx.xml('<UpdateAccessKeyResponse><ResponseMetadata /></UpdateAccessKeyResponse>')),
      ),
    );
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
    testRender(<AccountUserAccessKeys />);

    await screen.findByText('AKIAEXAMPLE', undefined, { timeout: 4000 });
    await userEvent.click(screen.getAllByRole('checkbox')[0]);

    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: expect.arrayContaining(['listIAMUserAccessKey']) }),
    );
  });
  it('shows the loader in the table while the IAM client is not logged in yet', () => {
    jest.spyOn(IAMProviderModule, 'useIAMClient').mockReturnValue(new IAMClient(TEST_API_BASE_URL));

    testRender(<AccountUserAccessKeys />);

    expect(within(screen.getByRole('grid')).getByText('Loading access keys...')).toBeInTheDocument();
  });
  it('shows the error in the table when listing the access keys fails', async () => {
    server.use(rest.post(`${TEST_API_BASE_URL}/`, (_req, res, ctx) => res(ctx.status(500, 'error'))));

    testRender(<AccountUserAccessKeys />);

    expect(
      await within(screen.getByRole('grid')).findByText(/an error occurred while loading the access keys/i, undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
  });
});
