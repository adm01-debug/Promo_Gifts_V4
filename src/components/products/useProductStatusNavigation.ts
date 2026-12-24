import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Navegação dos badges de status do produto (novidade, promoção, destaque, kit).
 * Quando o chamador passa `onStatusClick`, ele decide o destino; sem isso,
 * cai nas rotas padrão do catálogo.
 */
export function useProductStatusNavigation(
  onStatusClick?: (type: string, value?: number | string) => void,
) {
  const navigate = useNavigate();

  return useCallback(
    (type: string, value?: number | string) => {
      if (onStatusClick) {
        onStatusClick(type, value);
        return;
      }

      switch (type) {
        case 'novelty':
          navigate('/novidades');
          break;
        case 'promotion':
          navigate('/filtros?onSale=1');
          break;
        case 'featured':
          navigate('/filtros?featured=1');
          break;
        case 'kit':
          navigate('/filtros?isKit=1');
          break;
      }
    },
    [onStatusClick, navigate],
  );
}
