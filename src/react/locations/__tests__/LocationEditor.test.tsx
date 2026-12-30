import { render, screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactElement } from 'react';
import { getConfigOverlay, getInstanceStatus, INSTANCE_ID } from '../../../js/mock/managementClientMSWHandlers';
import { mockOffsetSize, selectClick, TEST_API_BASE_URL, testRender, Wrapper } from '../../utils/testUtil';
import LocationEditor, { buildLocationTypeOptions } from '../LocationEditor';

let mockRouteParams: { locationName?: string } = {};
jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useParams: () => mockRouteParams,
}));

jest.setTimeout(60_000);
const server = setupServer(
  getConfigOverlay(TEST_API_BASE_URL, INSTANCE_ID),
  getInstanceStatus(TEST_API_BASE_URL, INSTANCE_ID),
);

beforeAll(() => {
  server.listen();
  mockOffsetSize(2000, 2000);
});
afterEach(() => {
  server.resetHandlers();
  mockRouteParams = {};
});
afterAll(() => server.close());

const generateMockLocations = (count: number) => {
  const locations: Record<string, any> = {};
  for (let i = 1; i <= count; i++) {
    locations[`location-${i}`] = {
      name: `location-${i}`,
      locationType: 'location-test',
      objectId: `id-${i}`,
      details: {},
    };
  }
  return locations;
};

const setupLocations = (count: number) => {
  server.use(
    rest.get(`${TEST_API_BASE_URL}/api/v1/config/overlay/view/${INSTANCE_ID}`, (_, res, ctx) =>
      res(
        ctx.json({
          locations: generateMockLocations(count),
          users: [],
          endpoints: [],
        }),
      ),
    ),
  );
};

describe('LocationEditor', () => {
  const selectors = {
    loadingLocation: () => screen.getByText('Loading location...'),
    selectLocationType: () => screen.getByRole('combobox', { name: /location type \*/i }),
    inputLocationType: () => screen.getByRole('combobox', { name: /location type \*/i }),
    optionLocationType: (locationName: string | RegExp) => screen.getByRole('option', { name: locationName }),
  };

  it('should hide the artesca storage service if it is already created', async () => {
    //S
    server.use(
      rest.get(`${TEST_API_BASE_URL}/api/v1/config/overlay/view/${INSTANCE_ID}`, (_, res, ctx) =>
        res(
          ctx.json({
            locations: {
              'us-east-2': {
                details: {
                  bootstrapList: ['artesca-storage-service-hdservice-proxy.xcore.svc:18888'],
                  repoId: null,
                },
                locationType: 'location-scality-hdclient-v2',
                name: 'us-east-2',
                objectId: '22f31240-4bd3-11ee-98b3-1e5b6f897bc7',
              },
            },
          }),
        ),
      ),
    );
    render(<LocationEditor />, { wrapper: Wrapper });
    await waitForElementToBeRemoved(() => selectors.loadingLocation());
    //E
    selectClick(selectors.selectLocationType());
    //V
    await waitFor(() => {
      expect(screen.queryByText('Storage Service for ARTESCA')).toBeNull();
    });
  });

  it('should not display a banner when fewer than 6 locations exist', async () => {
    setupLocations(5);

    testRender(<LocationEditor />);
    await waitForElementToBeRemoved(() => selectors.loadingLocation());

    expect(screen.queryByText(/locations have been created on this instance/i)).toBeNull();
    expect(screen.queryByText(/storage locations. It is strongly recommended/i)).toBeNull();
  });

  it('should display a warning banner when 6-9 locations exist', async () => {
    setupLocations(8);

    testRender(<LocationEditor />);
    await waitForElementToBeRemoved(() => selectors.loadingLocation());

    await waitFor(() => {
      const warningText = screen.getByText(/8 of 10 locations have been created on this instance/i);
      expect(warningText).toBeInTheDocument();
    });
  });

  it('should display a danger banner when 10 or more locations exist', async () => {
    setupLocations(12);

    testRender(<LocationEditor />);
    await waitForElementToBeRemoved(() => selectors.loadingLocation());

    await waitFor(() => {
      const dangerText = screen.getByText(/This instance has already 12 storage locations/i);
      expect(dangerText).toBeInTheDocument();
    });
  });

  describe('apply delay message', () => {
    const locationUrl = `${TEST_API_BASE_URL}/api/v1/config/${INSTANCE_ID}/location`;
    let runningConfigurationVersion = 1;

    const savedLocation = { name: 'my-local', locationType: 'location-file-v1', objectId: 'id-1', details: {} };

    const useInstanceStatusVersion = () => {
      runningConfigurationVersion = 1;
      server.use(
        rest.get(`${TEST_API_BASE_URL}/api/v1/instance/${INSTANCE_ID}/status`, (_, res, ctx) =>
          res(
            ctx.json({
              state: {
                capabilities: { locationTypeHyperdriveV2: true },
                lastSeen: new Date().toISOString(),
                serverVersion: '1.0.0',
                runningConfigurationVersion,
              },
              metrics: {},
            }),
          ),
        ),
      );
    };

    const fillAndCreate = async () => {
      await waitForElementToBeRemoved(() => selectors.loadingLocation());
      await userEvent.type(screen.getByRole('textbox', { name: /location name/i }), 'my-local');
      await selectClick(selectors.selectLocationType());
      await userEvent.click(selectors.optionLocationType('Storage Service for ARTESCA'));
      await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    };

    it('should warn that creating the location takes time before the response', async () => {
      useInstanceStatusVersion();
      setupLocations(0);
      let releasePost: () => void = () => {};
      const postGate = new Promise<void>((resolve) => {
        releasePost = resolve;
      });
      server.use(
        rest.post(locationUrl, async (_, res, ctx) => {
          await postGate;
          return res(ctx.status(201), ctx.json(savedLocation));
        }),
      );

      testRender(<LocationEditor />);
      await fillAndCreate();

      expect(await screen.findByText(/creating the location takes time/)).toBeInTheDocument();
      expect(screen.queryByText(/Location saved\. Expect some delay/)).toBeNull();
      expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
      releasePost();
    });

    it('should not report the location as saved when saving again after the apply check failed', async () => {
      useInstanceStatusVersion();
      setupLocations(0);
      const statusUrl = `${TEST_API_BASE_URL}/api/v1/instance/${INSTANCE_ID}/status`;
      server.use(
        rest.post(locationUrl, (_, res, ctx) => {
          server.use(rest.get(statusUrl, (_, res, ctx) => res(ctx.status(500))));
          return res(ctx.status(201), ctx.json(savedLocation));
        }),
      );

      testRender(<LocationEditor />);
      await fillAndCreate();
      expect(await screen.findByText('Could not save: Error while saving location')).toBeInTheDocument();

      let releaseStatus: () => void = () => {};
      const statusGate = new Promise<void>((resolve) => {
        releaseStatus = resolve;
      });
      server.use(
        rest.get(statusUrl, async (_, res, ctx) => {
          await statusGate;
          return res(ctx.json({ state: { runningConfigurationVersion }, metrics: {} }));
        }),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Create' }));

      expect(await screen.findByText(/creating the location takes time/)).toBeInTheDocument();
      expect(screen.queryByText(/Location saved\. Expect some delay/)).toBeNull();
      expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
      releaseStatus();
    });

    it('should show the applying message after the location is created and hide it once the version is bumped', async () => {
      useInstanceStatusVersion();
      setupLocations(0);
      server.use(rest.post(locationUrl, (_, res, ctx) => res(ctx.status(201), ctx.json(savedLocation))));

      testRender(<LocationEditor />);
      await fillAndCreate();

      expect(await screen.findByText(/Location saved\. Expect some delay/)).toBeInTheDocument();
      expect(screen.queryByText(/creating the location takes time/)).toBeNull();
      expect(screen.getByRole('button', { name: /applying/i })).toBeDisabled();

      runningConfigurationVersion = 2;

      await waitFor(() => {
        expect(screen.queryByText(/Location saved\. Expect some delay/)).toBeNull();
      });
    });

    it('should show the applying message after the location is edited and hide it once the version is bumped', async () => {
      useInstanceStatusVersion();
      mockRouteParams = { locationName: 'my-local' };
      server.use(
        rest.get(`${TEST_API_BASE_URL}/api/v1/config/overlay/view/${INSTANCE_ID}`, (_, res, ctx) =>
          res(ctx.json({ locations: { 'my-local': savedLocation }, users: [], endpoints: [] })),
        ),
        rest.put(`${locationUrl}/my-local`, (_, res, ctx) => res(ctx.status(201), ctx.json(savedLocation))),
      );

      testRender(<LocationEditor />);
      await waitForElementToBeRemoved(() => selectors.loadingLocation());
      await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      expect(await screen.findByText(/Changes saved\. Expect some delay/)).toBeInTheDocument();
      expect(screen.queryByText(/saving the changes takes time/)).toBeNull();
      expect(screen.getByRole('button', { name: /applying/i })).toBeDisabled();

      runningConfigurationVersion = 2;

      await waitFor(() => {
        expect(screen.queryByText(/Changes saved\. Expect some delay/)).toBeNull();
      });
    });
  });
});

type OptionElement = ReactElement<{ disabled: boolean; value: string; children: string }>;

describe('buildLocationTypeOptions', () => {
  it('emits each group header as a disabled Option', () => {
    const result = buildLocationTypeOptions([
      { label: 'My Group', options: [{ value: 'a', label: 'A', disabled: false, category: 'crr' }] },
    ]);
    const header = result[0] as OptionElement;
    expect(header.props.disabled).toBe(true);
    expect(header.props.children).toBe('My Group');
  });

  it('propagates the disabled flag from filtered options to Options', () => {
    const result = buildLocationTypeOptions([
      { label: 'X', options: [{ value: 'a', label: 'A', disabled: true, category: 'crr' }] },
    ]);
    const option = result[1] as OptionElement;
    expect(option.props.disabled).toBe(true);
    expect(option.props.value).toBe('a');
  });
});
