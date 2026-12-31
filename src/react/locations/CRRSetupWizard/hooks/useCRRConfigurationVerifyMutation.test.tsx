import { act, renderHook, waitFor } from '@testing-library/react';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import { createQueryWrapper } from '../../../utils/testQueryClient';
import { ServiceError } from '../api/crrConfiguratorClient';
import type { VerifyRequestBody } from '../api/types';
import { useCRRConfigurationVerifyMutation } from './useCRRConfigurationVerifyMutation';

const VERIFY_URL = '/crr-configurator/api/v1/verify';
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const buildWrapper = () => createQueryWrapper();

const VERIFY_BODY: VerifyRequestBody = {
  destinationConnection: {
    baseDomain: 'crr-dest.artesca.local',
    adminUser: 'scality',
    adminPassword: 'test',
  },
  destinationCertificate: '-----BEGIN CERTIFICATE-----\nx\n-----END CERTIFICATE-----',
};

describe('useCRRConfigurationVerifyMutation', () => {
  it('exposes the discovered endpoints on success', async () => {
    server.use(
      rest.post(VERIFY_URL, (_req, res, ctx) =>
        res(ctx.json({ ok: true, endpoints: [{ hostname: 's3.crr-dest.artesca.local', locationName: 'us-east-1' }] })),
      ),
    );

    const { result } = renderHook(() => useCRRConfigurationVerifyMutation(), {
      wrapper: buildWrapper(),
    });
    act(() => result.current.mutate(VERIFY_BODY));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      ok: true,
      endpoints: [{ hostname: 's3.crr-dest.artesca.local', locationName: 'us-east-1' }],
    });
  });

  it('exposes a ServiceError when the configurator returns problem+json', async () => {
    server.use(
      rest.post(VERIFY_URL, (_req, res, ctx) =>
        res(
          ctx.status(400),
          ctx.set('Content-Type', 'application/problem+json'),
          ctx.body(
            JSON.stringify({
              type: 'about:blank',
              title: 'Invalid destination certificate',
              status: 400,
              code: 'DestinationCertificateInvalid',
            }),
          ),
        ),
      ),
    );

    const { result } = renderHook(() => useCRRConfigurationVerifyMutation(), {
      wrapper: buildWrapper(),
    });
    act(() => result.current.mutate(VERIFY_BODY));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ServiceError);
    expect(result.current.error).toMatchObject({
      problem: { code: 'DestinationCertificateInvalid' },
    });
  });
});
