import React from 'react';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@root/test-utils/render';

import { GradeRuler } from '../GradeRuler';

let mockWindow = { width: 412, height: 892, scale: 2.625, fontScale: 1 };

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

// a célula de nota tem 28dp ou, com a letra grande, a entrelinha dela (20sp)
it.each([
  [1, 28],
  [1.3, 28],
  [2, 40],
])(
  'keeps the ruler level with the grades with the font at %s',
  async (fontScale, height) => {
    mockWindow = { ...mockWindow, fontScale };
    await renderWithProviders(
      <GradeRuler have={8.5} need={5.5} goal={7} tone="info" />,
    );
    const scale = screen.getByText('média 7').parent!.parent!;
    expect(scale).toHaveStyle({ height });
  },
);
