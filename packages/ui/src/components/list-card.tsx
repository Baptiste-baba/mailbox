import { Fragment, type ReactNode } from 'react';
import { Card } from './card.tsx';
import { Skeleton } from './skeleton.tsx';
import { StateMessage } from './state-message.tsx';

interface ListCardProps<Item extends { id: string }> {
  /** The items, once they came: until then, rows in their shape hold their place. */
  items: readonly Item[] | undefined;
  /** Why the items could not come, and how to ask for them again: shown in place of the rows. */
  error: { message: string; action: { label: string; onClick: () => void } } | undefined;
  /** What the card says when there is no item. */
  emptyMessage: string;
  /** The row of an item: a `ListRow`. */
  renderRow: (item: Item) => ReactNode;
}

/** A card listing items one per row, or telling why it lists none. */
export function ListCard<Item extends { id: string }>(props: ListCardProps<Item>) {
  return (
    <Card>
      <ListContent {...props} />
    </Card>
  );
}

function ListContent<Item extends { id: string }>({
  items,
  error,
  emptyMessage,
  renderRow,
}: ListCardProps<Item>) {
  if (items === undefined) {
    return error === undefined ? (
      <ListSkeleton />
    ) : (
      <StateMessage message={error.message} action={error.action} className="px-6 py-10" />
    );
  }
  if (items.length === 0) {
    return <StateMessage message={emptyMessage} className="px-6 py-10" />;
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <Fragment key={item.id}>{renderRow(item)}</Fragment>
      ))}
    </ul>
  );
}

interface ListRowProps {
  /** A mark before the text, such as a dot or an icon, centred in a box of 18 px. */
  leading: ReactNode;
  title: string;
  /** Under the title: the details of the item, one line each. */
  children: ReactNode;
  /** After the text, such as a status and the actions on the item. */
  trailing: ReactNode;
}

/** The row of an item in a `ListCard`. */
export function ListRow({ leading, title, children, trailing }: ListRowProps) {
  return (
    <li className="flex items-center gap-4 py-4 pr-4 pl-6">
      <span className="grid size-4.5 flex-none place-items-center text-ink-2">{leading}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-medium text-ink">{title}</span>
        {children}
      </div>
      {trailing}
    </li>
  );
}

/** Two rows in the shape of items, line for line: nothing moves once they arrive. */
function ListSkeleton() {
  return (
    <ul aria-hidden="true" className="divide-y divide-line">
      {['first', 'second'].map((row) => (
        <li key={row} className="flex items-center gap-4 px-6 py-4">
          <Skeleton className="size-4.5 flex-none" />
          <div className="flex flex-1 flex-col">
            <div className="flex h-5.5 items-center">
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-56" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
