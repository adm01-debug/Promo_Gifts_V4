import { toast } from 'sonner';

export function buildMockupToastMessage(
  technique: string,
  revisionsLeft?: number,
): { title: string; description: string } {
  const title = `Mockup gerado com ${technique}`;
  const description =
    revisionsLeft !== undefined && revisionsLeft > 0
      ? `Você ainda tem ${revisionsLeft} revisões disponíveis.`
      : 'Resultado final.';
  return { title, description };
}

export function toastMockupSaved(productName: string): void {
  toast.success(`Mockup de ${productName} salvo no histórico!`);
}

export function toastMockupError(reason?: string): void {
  toast.error(reason || 'Erro ao gerar mockup. Tente novamente.');
}
