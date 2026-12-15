import { screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import { getConfigOverlay, getInstanceStatus, INSTANCE_ID } from '../../../js/mock/managementClientMSWHandlers';
import { useArtescaLibrary } from '../../next-architecture/ui/ArtescaLibraryProvider';
import { renderWithRouterMatch, selectClick, TEST_API_BASE_URL } from '../../utils/testUtil';
import EndpointCreate from '../EndpointCreate';

jest.mock('../../next-architecture/ui/ArtescaLibraryProvider');
const mockUseArtescaLibrary = useArtescaLibrary as jest.Mock;

const server = setupServer(getConfigOverlay(TEST_API_BASE_URL, INSTANCE_ID));

describe('EndpointCreate', () => {
  beforeAll(() => server.listen());
  beforeEach(() => {
    mockUseArtescaLibrary.mockReturnValue({
      useArtescaPlusVeeamDefaultOrOpenMode: () => ({
        artescaPlusVeeamDefaultOrOpenMode: 'default',
        artescaPlusVeeamDefaultOrOpenModeStatus: 'success',
      }),
    });
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  it('should disable cold location as a source storage location when creating a data service', async () => {
    const coldLocation = 'europe25-myroom-cold';
    //E
    await renderWithRouterMatch(<EndpointCreate />);

    await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

    await selectClick(screen.getByRole('textbox', { name: /Storage Location/i }));
    //V
    expect(screen.queryByRole('option', { name: new RegExp(coldLocation, 'i') })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should always render the warning message', async () => {
    const coldLocation = 'europe25-myroom-cold';
    //E
    await renderWithRouterMatch(<EndpointCreate />);

    await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

    const warningMessages = [
      `Expect some delay—creating a new Data Service takes time.`,
      `Creating a new Data Service will regenerate all Certificates related to Data Services. If these Certificates were already replaced by ones issued by your Authority, they will have to be replaced again. Contact your Platform admin if needed.`,
    ];

    warningMessages.forEach((message) => {
      expect(screen.getByText(message)).toBeInTheDocument();
    });
  });
  it('should disable the create data service button in Artesca+Veeam default mode', async () => {
    renderWithRouterMatch(<EndpointCreate />);
    await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

    expect(screen.getByRole('button', { name: /Create/ })).toBeDisabled();
    await userEvent.hover(screen.getByRole('button', { name: /Create/ }));
    await waitFor(() => {
      expect(
        screen.getByText(
          /This action is disabled in the default ARTESCA \+ Veeam deployment due to enforced security settings. Please refer to the documentation to enable this functionality./i,
        ),
      ).toBeInTheDocument();
    });
  });
  it('should enable the create data service button in Artesca+Veeam open mode', async () => {
    mockUseArtescaLibrary.mockReturnValue({
      useArtescaPlusVeeamDefaultOrOpenMode: () => ({
        artescaPlusVeeamDefaultOrOpenMode: 'open',
        artescaPlusVeeamDefaultOrOpenModeStatus: 'success',
      }),
    });
    renderWithRouterMatch(<EndpointCreate />);
    await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));
    userEvent.type(screen.getByRole('textbox', { name: /Hostname/i }), 'test');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Create/ })).toBeEnabled();
    });
  });

  describe('hostname', () => {
    beforeEach(() => {
      mockUseArtescaLibrary.mockReturnValue({
        useArtescaPlusVeeamDefaultOrOpenMode: () => ({
          artescaPlusVeeamDefaultOrOpenMode: 'open',
          artescaPlusVeeamDefaultOrOpenModeStatus: 'success',
        }),
      });
    });

    it('should tell the user that hostnames must be lowercase', async () => {
      renderWithRouterMatch(<EndpointCreate />);
      await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

      expect(screen.getByText('Must be lowercase. Uppercase letters are converted as you type.')).toBeInTheDocument();
    });

    it('should convert an uppercase hostname to lowercase while typing', async () => {
      renderWithRouterMatch(<EndpointCreate />);
      await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

      const hostname = screen.getByRole('textbox', { name: /Hostname/i });
      await userEvent.type(hostname, 'S3.Example.COM');

      expect(hostname).toHaveValue('s3.example.com');
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Create/ })).toBeEnabled();
      });
    });

    it('should send the lowercase hostname to the API', async () => {
      let createdEndpoint: { hostname: string; locationName: string } | undefined;
      server.use(
        getInstanceStatus(TEST_API_BASE_URL, INSTANCE_ID),
        rest.post(`${TEST_API_BASE_URL}/api/v1/config/${INSTANCE_ID}/endpoint`, async (req, res, ctx) => {
          createdEndpoint = req.body as { hostname: string; locationName: string };
          return res(ctx.status(201), ctx.json(createdEndpoint));
        }),
      );
      renderWithRouterMatch(<EndpointCreate />);
      await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

      await userEvent.type(screen.getByRole('textbox', { name: /Hostname/i }), 'S3.UPPERCASE.Example.com');
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Create/ })).toBeEnabled();
      });
      await userEvent.click(screen.getByRole('button', { name: /Create/ }));

      await waitFor(() => {
        expect(createdEndpoint?.hostname).toBe('s3.uppercase.example.com');
      });
    });

    it.each([
      'my_endpoint.example.com',
      's3.example.com.',
      '-s3.example.com',
      's3..example.com',
      'https://s3.example.com',
      '*.s3.example.com',
    ])('should reject the invalid hostname %s', async (invalidHostname) => {
      renderWithRouterMatch(<EndpointCreate />);
      await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

      await userEvent.type(screen.getByRole('textbox', { name: /Hostname/i }), invalidHostname);

      await waitFor(() => {
        expect(screen.getByText(/"Hostname" must be a valid DNS name/)).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: /Create/ })).toBeDisabled();
    });

    it.each(['s3.example.com', 'storage001', 'zenko-cloudserver-replicator'])(
      'should accept the valid hostname %s',
      async (validHostname) => {
        renderWithRouterMatch(<EndpointCreate />);
        await waitForElementToBeRemoved(() => screen.getByText('Loading locations...'));

        await userEvent.type(screen.getByRole('textbox', { name: /Hostname/i }), validHostname);

        await waitFor(() => {
          expect(screen.getByRole('button', { name: /Create/ })).toBeEnabled();
        });
      },
    );
  });
});
