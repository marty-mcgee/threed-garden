'use client';

import { useActionState, useEffect } from 'react';
import { Button } from '@/components/ui/button';

export function FinishSetupForm({ finishSetupAction }: { finishSetupAction: () => Promise<boolean> }) {
  const [completed, submit, pending] = useActionState(finishSetupAction, false);

  useEffect(() => {
    if (completed) {
      // A fresh document loads the committed role into the Admin session provider.
      window.location.replace('/admin/users');
    }
  }, [completed]);

  return (
    <form action={submit} aria-busy={pending || completed}>
      <Button
        type="submit"
        disabled={pending || completed}
        className="min-h-11 w-full rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
      >
        {pending || completed ? 'Finishing Setup...' : 'Finish Setup'}
      </Button>
    </form>
  );
}
