import { createRef } from 'react';
import { describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { TintedBox } from './tinted-box.tsx';

describe('TintedBox', () => {
  test('is a region named after its title, with its content', async () => {
    const screen = await render(
      <TintedBox title="En bref" icon={<svg aria-hidden="true" />}>
        Le contrat est prêt.
      </TintedBox>,
    );

    const box = screen.getByRole('region', { name: 'En bref' });
    await expect.element(box).toBeVisible();
    await expect.element(box.getByRole('heading', { name: 'En bref' })).toBeVisible();
    await expect.element(box.getByText('Le contrat est prêt.')).toBeVisible();
  });

  test('sets apart what it is given aside, under its content', async () => {
    const screen = await render(
      <TintedBox title="En bref" icon={<svg aria-hidden="true" />} aside="Signer le contrat.">
        Le contrat est prêt.
      </TintedBox>,
    );

    const content = screen.getByText('Le contrat est prêt.').element();
    const aside = screen.getByText('Signer le contrat.').element();
    expect(content.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(content.contains(aside)).toBe(false);
  });

  test('tells screen readers to wait while its content is busy', async () => {
    const screen = await render(
      <TintedBox title="En bref" icon={<svg aria-hidden="true" />} busy>
        …
      </TintedBox>,
    );

    await expect
      .element(screen.getByRole('region', { name: 'En bref' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  test('takes the focus from a script, never from Tab', async () => {
    const box = createRef<HTMLElement>();
    const screen = await render(
      <>
        <button type="button">Avant</button>
        <TintedBox ref={box} title="En bref" icon={<svg aria-hidden="true" />}>
          Le contrat est prêt.
        </TintedBox>
        <button type="button">Après</button>
      </>,
    );

    box.current?.focus();
    await expect.element(screen.getByRole('region', { name: 'En bref' })).toHaveFocus();
    screen.getByRole('button', { name: 'Avant' }).element().focus();
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Après' })).toHaveFocus();
  });
});
