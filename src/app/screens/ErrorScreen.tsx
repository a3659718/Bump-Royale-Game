import type { ReactNode } from 'react';
import { useApp } from '../../state/AppContext';
import { Btn } from '../../components/ui';

export function ErrorScreen(): ReactNode {
  const { t, actions } = useApp();
  return (
    <main className="screen error" role="alert" data-testid="error-screen">
      <div className="card">
        <h1>😵 {t('error.title')}</h1>
        <Btn variant="big" onClick={actions.recover} testId="recover">
          {t('error.recover')}
        </Btn>
      </div>
    </main>
  );
}
