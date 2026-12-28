/** "Abrir revisão do kit" do celular: diz o que falta em vez de não fazer nada. */
import { Button } from '@/components/ui/button';
import { getReviewBlockReason } from '@/hooks/kit-builder/wizard-navigation';
import type { KitBuilderFlow, KitState } from '@/lib/kit-builder';

interface KitReviewButtonProps {
  flow: KitBuilderFlow;
  kitState: KitState;
  onOpen: () => void;
}

export function KitReviewButton({ flow, kitState, onOpen }: KitReviewButtonProps) {
  const reason = getReviewBlockReason(flow, kitState);
  return (
    <div className="space-y-1">
      <Button
        className="w-full"
        disabled={!!reason}
        aria-describedby={reason ? 'kit-review-reason' : undefined}
        onClick={onOpen}
      >
        Abrir revisão do kit
      </Button>
      {reason && (
        <p id="kit-review-reason" className="text-center text-xs text-muted-foreground">
          {reason}
        </p>
      )}
    </div>
  );
}
