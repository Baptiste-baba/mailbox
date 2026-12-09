import { describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { ListCard, ListRow } from './list-card.tsx';

interface Fruit {
  id: string;
  name: string;
}

const fruits: Fruit[] = [
  { id: 'apple', name: 'Pomme' },
  { id: 'pear', name: 'Poire' },
];

function fruitList(items: Fruit[] | undefined, error?: { onClick: () => void }) {
  return (
    <ListCard
      items={items}
      error={
        error === undefined
          ? undefined
          : {
              message: 'Impossible de charger les fruits.',
              action: { label: 'Réessayer', ...error },
            }
      }
      emptyMessage="Aucun fruit."
      renderRow={(fruit) => (
        <ListRow leading={null} title={fruit.name} trailing={null}>
          <span>{fruit.id}</span>
        </ListRow>
      )}
    />
  );
}

describe('ListCard', () => {
  test('lists each item in a row of its own', async () => {
    const screen = await render(fruitList(fruits));

    const rows = screen.getByRole('listitem');
    await expect.element(rows.first()).toHaveTextContent('Pommeapple');
    await expect.element(rows.last()).toHaveTextContent('Poirepear');
  });

  test('says when there is no item', async () => {
    const screen = await render(fruitList([]));

    await expect.element(screen.getByText('Aucun fruit.')).toBeVisible();
    expect(screen.getByRole('listitem').elements()).toHaveLength(0);
  });

  test('holds the place of the items while they load, out of reach of screen readers', async () => {
    const screen = await render(fruitList(undefined));

    expect(screen.getByRole('listitem').elements()).toHaveLength(0);
    expect(screen.container.querySelectorAll('li')).toHaveLength(2);
  });

  test('says why the items could not come, and asks for them again', async () => {
    const onClick = vi.fn();
    const screen = await render(fruitList(undefined, { onClick }));

    await expect.element(screen.getByText('Impossible de charger les fruits.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
