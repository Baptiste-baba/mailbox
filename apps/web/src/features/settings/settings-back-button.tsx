import { useNavigate } from '@tanstack/react-router';
import { BackButton } from '../../back-button.tsx';
import { useLayout } from '../../shell/layout.ts';
import { useGoBack } from '../../use-go-back.ts';

/**
 * On a phone, upright or turned, where the settings take the whole screen, the way back to where
 * they were opened from, or to the inbox. Beside the sidebar, there is nothing to go back to.
 */
export function SettingsBackButton() {
  const layout = useLayout();
  const navigate = useNavigate();
  const goBack = useGoBack(() => navigate({ to: '/$view', params: { view: 'inbox' } }));
  return layout === 'desktop' ? null : <BackButton onBack={goBack} />;
}
