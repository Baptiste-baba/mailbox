import {
  Avatar,
  BarButton,
  Card,
  ColumnResizeHandle,
  FileChip,
  PaneMessage,
  ResizableColumn,
  ResizableColumns,
  RowLink,
  Skeleton,
  StateMessage,
  TintedBox,
} from '@mailbox/ui';
import { FileTextIcon, ReplyIcon, TextAlignStartIcon } from 'lucide-react';
import { CatalogSection, noop, SampleName } from './catalog-section.tsx';

export function SurfacesSection() {
  return (
    <CatalogSection title="Surfaces et états">
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-1 rounded-md bg-chrome p-1.5">
          <RowLink href="#" aria-current="page">
            <Avatar name="Claire Dubois" />
            <span className="flex flex-col">
              <span className="font-semibold">Claire Dubois</span>
              <span>Dîner samedi ?</span>
            </span>
          </RowLink>
          <RowLink href="#">
            <Avatar name="Paul Martin" />
            <span className="flex flex-col">
              <span className="font-medium">Paul Martin</span>
              <span>Compte rendu</span>
            </span>
          </RowLink>
        </div>
        <SampleName name="<RowLink> · carte d’une liste, encadrée de bleu quand elle est la page courante" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="rounded-md bg-page p-4">
          <Card className="flex flex-col gap-3 p-4">
            <p className="text-body">Vous trouverez ci-joint la version finale du contrat.</p>
            <div>
              <FileChip icon={<FileTextIcon />} name="Contrat_v3.pdf" details="PDF, 214 ko" />
            </div>
            <BarButton icon={<ReplyIcon />} onClick={noop}>
              Répondre à Claire Dubois
            </BarButton>
          </Card>
        </div>
        <SampleName name="<Card>, <FileChip> et <BarButton> · un message, sa pièce jointe, sa réponse" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-24 overflow-hidden rounded-md border border-line">
          <ResizableColumns id="catalog-columns" className="h-full">
            <ResizableColumn
              id="catalog-left"
              defaultSize="35%"
              minSize={80}
              className="bg-chrome p-3"
            >
              Liste
            </ResizableColumn>
            <ColumnResizeHandle />
            <ResizableColumn id="catalog-right" minSize={80} className="bg-page p-3">
              Fil
            </ResizableColumn>
          </ResizableColumns>
        </div>
        <SampleName name="<ResizableColumns> · glisser le filet, flèches une fois sélectionné, double-clic pour revenir" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-3 rounded-md bg-surface p-4">
          <TintedBox
            title="En bref"
            icon={<TextAlignStartIcon />}
            aside="Renvoyer le contrat signé avant vendredi."
          >
            Le contrat est prêt : paiement à 30 jours, deux jours de télétravail.
          </TintedBox>
          <TintedBox title="Détail" icon={<TextAlignStartIcon />} size="sm">
            Une seule ligne de texte.
          </TintedBox>
          <TintedBox title="En attente" icon={<TextAlignStartIcon />} size="sm">
            <span className="flex h-lh items-center">
              <Skeleton tone="tint" className="h-3 w-3/4" />
            </span>
          </TintedBox>
        </div>
        <SampleName name='<TintedBox> · size="md" garde la place de trois lignes, size="sm" d’une ; aside à part, sous le texte ; <Skeleton tone="tint"> en attente du texte' />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-4 rounded-md bg-chrome py-6">
          <StateMessage
            message="Impossible de charger les mails."
            action={{ label: 'Réessayer', onClick: noop }}
          />
          <StateMessage
            message="Impossible de charger la suite."
            action={{ label: 'Réessayer', onClick: noop }}
            layout="inline"
            className="justify-center"
          />
        </div>
        <SampleName name='<StateMessage> · layout="block" pour une zone, layout="inline" en fin de liste' />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex h-56 rounded-md bg-page">
          <PaneMessage message="Choisis un mail dans la liste, ou parcours-la avec J et K." />
        </div>
        <SampleName name="<PaneCard> et <PaneMessage> · la carte qui remplit un volet, ici avec un message" />
      </div>
    </CatalogSection>
  );
}
