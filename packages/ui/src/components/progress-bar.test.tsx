import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { ProgressBar } from './progress-bar.tsx';

describe('ProgressBar', () => {
  test('tells screen readers what advances, and how far', async () => {
    const screen = await render(
      <ProgressBar label="Avancement de la copie" value={1234} max={9761} />,
    );

    const bar = screen.getByRole('progressbar', { name: 'Avancement de la copie' });
    await expect.element(bar).toHaveAttribute('value', '1234');
    await expect.element(bar).toHaveAttribute('max', '9761');
  });
});
