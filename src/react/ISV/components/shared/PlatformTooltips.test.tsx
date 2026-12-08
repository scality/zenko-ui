import { render, screen } from '@testing-library/react';
import { Wrapper } from '../../../utils/testUtil';
import { ApplicationTooltip, CapacityTooltip, VeeamCapacityTooltip } from './PlatformTooltips';

const capacityBullets = [
  'This capacity is reported to Veeam through the Smart Object Storage API (SOSAPI). Veeam uses it to show the free space of the repository.',
  'This capacity is not a quota. ARTESCA keeps accepting data and Veeam keeps running jobs once it is reached. Veeam warns when free space drops below its notification threshold (10% by default).',
  'On ARTESCA+, when the assistant creates the Veeam repository, Veeam "Limit object storage consumption" is also set to this value, rounded up to the next whole TB or PB. Once this limit is reached, Veeam lets running jobs finish and does not start new ones.',
  "Prefilled at 80% of the ARTESCA platform's capacity (recommended).",
];

describe('PlatformTooltips', () => {
  describe.each([
    ['CapacityTooltip', CapacityTooltip],
    ['VeeamCapacityTooltip', VeeamCapacityTooltip],
  ])('%s', (_name, Tooltip) => {
    it('should render the four capacity bullets', () => {
      render(<Tooltip />, { wrapper: Wrapper });

      for (const bullet of capacityBullets) {
        expect(screen.getByText(bullet)).toBeInTheDocument();
      }
      expect(screen.getAllByRole('listitem')).toHaveLength(4);
    });

    it('should not contain the old wording', () => {
      render(<Tooltip />, { wrapper: Wrapper });

      expect(screen.queryByText(/Keep in mind/)).not.toBeInTheDocument();
      expect(screen.queryByText(/stop backup activities/)).not.toBeInTheDocument();
      expect(screen.queryByText(/storage capacity limit/)).not.toBeInTheDocument();
    });
  });

  describe('ApplicationTooltip', () => {
    it('should reference Repository capacity and not Max Repository Capacity', () => {
      render(<ApplicationTooltip />, { wrapper: Wrapper });

      expect(screen.getByText(/Repository capacity \(that provides notification/)).toBeInTheDocument();
      expect(screen.queryByText(/Max Repository Capacity/)).not.toBeInTheDocument();
    });
  });
});
