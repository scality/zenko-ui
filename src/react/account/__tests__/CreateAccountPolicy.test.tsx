import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import { mockOffsetSize, queryClient, TEST_API_BASE_URL, testRender } from '../../utils/testUtil';
import CreateAccountPolicy from '../CreateAccountPolicy';

const server = setupServer(
  rest.post(`${TEST_API_BASE_URL}/`, (req, res, ctx) => {
    return res(
      ctx.xml(`
    <ListUsersResponse xmlns="https://iam.amazonaws.com/doc/2010-05-08/">
        <CreatePolicyResult>
          <Policy>
            <PolicyName>S3-read-only-example-bucket</PolicyName>
            <DefaultVersionId>v1</DefaultVersionId>
            <PolicyId>AGPACKCEVSQ6C2EXAMPLE</PolicyId>
            <Path>/</Path>
            <Arn>arn:aws:iam::123456789012:policy/S3-read-only-example-bucket</Arn>
            <AttachmentCount>0</AttachmentCount>
            <CreateDate>2014-09-15T17:36:14.673Z</CreateDate>
            <UpdateDate>2014-09-15T17:36:14.673Z</UpdateDate>
          </Policy>
        </CreatePolicyResult>
        <ResponseMetadata>
            <RequestId>61221a552b4592e5b784</RequestId>
        </ResponseMetadata>
    </ListUsersResponse>
    `),
    );
  }),
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  mockOffsetSize(200, 100);
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('CreateAccountPolicy', () => {
  it('should display all fields for CreateAccountPolicy form', async () => {
    testRender(<CreateAccountPolicy />);
    expect(screen.getByText('Policy Creation')).toBeInTheDocument();
    expect(screen.getByText('* are required fields')).toBeInTheDocument();
    expect(screen.getByText('We are supporting AWS IAM standards.')).toBeInTheDocument();

    const policyNameInput = screen.getByRole('textbox', {
      name: /Policy name/i,
    });
    expect(policyNameInput).toBeInTheDocument();

    const copyButton = screen.getByRole('button', { name: /copy policy/i });
    expect(copyButton).toBeInTheDocument();

    const createButton = screen.getByRole('button', { name: /Create/i });
    expect(createButton).toBeInTheDocument();

    const cancelButton = screen.getByRole('button', { name: /Cancel/i });
    expect(cancelButton).toBeInTheDocument();
  });
  it('should disable Create button if policy name input and policy document textarea are empty', async () => {
    testRender(<CreateAccountPolicy />);
    const policyNameInput = screen.getByRole('textbox', {
      name: /Policy name/i,
    });

    await userEvent.click(policyNameInput);
    const createButton = screen.getByRole('button', { name: /Create/i });

    await userEvent.click(createButton);
    expect(createButton).toBeDisabled();
  });
  it('should check if create button is disabled when no policy name is provided', async () => {
    testRender(<CreateAccountPolicy />);
    const policyNameInput = screen.getByRole('textbox', {
      name: /Policy name/i,
    });
    const createButton = screen.getByRole('button', { name: /Create/i });
    await userEvent.type(policyNameInput, 'Foo');
    await waitFor(() => expect(createButton).toBeEnabled());
    await userEvent.clear(policyNameInput);
    await waitFor(() => expect(createButton).toBeDisabled());
    //V
    expect(screen.getByText('The policy name is required')).toBeInTheDocument();
    expect(createButton).toBeDisabled();
  });
  it('refreshes the policy list, even unmounted, once the policy is created', async () => {
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
    testRender(<CreateAccountPolicy />);

    await userEvent.type(screen.getByRole('textbox', { name: /Policy name/i }), 'Foo');
    const createButton = screen.getByRole('button', { name: /Create/i });
    await waitFor(() => expect(createButton).toBeEnabled());
    await userEvent.click(createButton);

    await waitFor(() =>
      expect(invalidateQueries).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: expect.arrayContaining(['listPolicies']), refetchInactive: true }),
      ),
    );
    invalidateQueries.mockRestore();
  });
  it('should check if Copy button is enabled if policy document is not empty', async () => {
    testRender(<CreateAccountPolicy />);

    const copyButton = screen.getByRole('button', { name: /copy policy/i });

    expect(copyButton).not.toBeDisabled();
  });
});
