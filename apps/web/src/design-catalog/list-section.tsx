import { Button, ListCard, ListRow, Section, Swatch } from '@mailbox/ui';
import { KeyRoundIcon, PlusIcon } from 'lucide-react';
import { CatalogSection, SampleName } from './catalog-section.tsx';

const noop = () => undefined;

const devices = [
  { id: 'iphone', name: 'iPhone', detail: 'Ajoutée le 27 nov.' },
  { id: 'mac', name: 'MacBook', detail: 'Ajoutée le 30 oct.' },
];

const removeButton = (
  <Button variant="text" size="sm" onClick={noop}>
    Retirer
  </Button>
);

export function ListSection() {
  return (
    <CatalogSection title="Listes">
      <div className="flex flex-col gap-2">
        <div className="rounded-md bg-page p-4">
          <Section
            title="Boîtes mail"
            level={2}
            description="Une ligne qui dit ce que la section contient."
            action={
              <Button variant="primary" onClick={noop}>
                <PlusIcon />
                Ajouter
              </Button>
            }
          >
            <ListCard
              items={[{ id: 'perso', name: 'Perso', detail: 'alex@example.com' }]}
              error={undefined}
              emptyMessage="Aucune boîte."
              renderRow={(item) => (
                <ListRow
                  leading={<Swatch color="azur" shape="circle" />}
                  title={item.name}
                  trailing={removeButton}
                >
                  <span className="truncate text-small text-ink-2">{item.detail}</span>
                </ListRow>
              )}
            />
          </Section>
        </div>
        <SampleName name="<Section level={2}>, <ListCard> et <ListRow> · une section de page qui liste des éléments" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-4 rounded-md bg-page p-4">
          <Section title="Passkeys" level={3} description="Une partie de section, sans action.">
            <ListCard
              items={devices}
              error={undefined}
              emptyMessage="Aucune passkey."
              renderRow={(item) => (
                <ListRow
                  leading={<KeyRoundIcon aria-hidden="true" className="icon-18" />}
                  title={item.name}
                  trailing={removeButton}
                >
                  <span className="text-small text-ink-2">{item.detail}</span>
                </ListRow>
              )}
            />
          </Section>
          <ListCard items={undefined} error={undefined} emptyMessage="" renderRow={() => null} />
          <ListCard
            items={[]}
            error={undefined}
            emptyMessage="Aucun élément."
            renderRow={() => null}
          />
        </div>
        <SampleName name="<Section level={3}> · puis une <ListCard> qui charge, et une vide" />
      </div>
    </CatalogSection>
  );
}
