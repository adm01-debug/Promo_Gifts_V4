import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { areaLimits, useAreaTechniqueLimits } from '@/hooks/mockup/useAreaTechniqueLimits';
import type { CustomizationOption } from '@/hooks/mockup/useMockupTechniques';
import type { PersonalizationArea } from '@/components/mockup/MultiAreaManager';

function option(tecnica_nome: string, width: number, height: number): CustomizationOption {
  return {
    technique_id: tecnica_nome,
    tecnica_nome,
    codigo_tabela: tecnica_nome,
    grupo_tecnica: '',
    max_width: width,
    max_height: height,
    efetiva_largura_max: width,
    efetiva_altura_max: height,
    max_cores: 2,
    cobra_por_cor: false,
    custo_setup: 0,
    is_curved: false,
    usa_dimensao: true,
    variacao_label: '',
    shape: '',
  };
}

const OPTIONS = [option('Serigrafia', 20, 10), option('Laser', 6, 3)];
const LOCATIONS = [{ location_name: 'Frente', options: OPTIONS }];
const AREA: PersonalizationArea = {
  id: 'a1',
  name: 'Frente',
  positionX: 50,
  positionY: 50,
  logoWidth: 5,
  logoHeight: 3,
  logoPreview: null,
  maxWidthCm: 20,
  maxHeightCm: 10,
  maxColors: 2,
};

describe('limite da área pela técnica escolhida', () => {
  it('usa só a técnica escolhida; sem ela no local, vale o maior do local', () => {
    expect(areaLimits(OPTIONS, 'laser')).toEqual({ maxWidthCm: 6, maxHeightCm: 3, maxColors: 2 });
    expect(areaLimits(OPTIONS, 'Bordado')).toEqual({
      maxWidthCm: 20,
      maxHeightCm: 10,
      maxColors: 2,
    });
  });

  it('atualiza a área ao trocar de técnica', () => {
    const { result, rerender } = renderHook(
      ({ technique }: { technique: string }) => {
        const [areas, setAreas] = useState([AREA]);
        useAreaTechniqueLimits(LOCATIONS, technique, areas, setAreas);
        return areas;
      },
      { initialProps: { technique: 'Serigrafia' } },
    );
    expect(result.current[0]?.maxWidthCm).toBe(20);

    rerender({ technique: 'Laser' });
    expect(result.current[0]).toMatchObject({ maxWidthCm: 6, maxHeightCm: 3 });
  });
});
