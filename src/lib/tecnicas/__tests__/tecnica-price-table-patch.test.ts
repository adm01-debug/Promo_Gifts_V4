import { describe, it, expect } from 'vitest';
import {
  toTecnicaPriceTablePatch,
  TECNICA_FIELD_NOT_PERSISTED_MESSAGE,
} from '@/lib/tecnicas/tecnica-price-table-patch';

describe('toTecnicaPriceTablePatch', () => {
  it('traduz os campos EN do admin para as colunas PT da tabela de pre?o', () => {
    const { data } = toTecnicaPriceTablePatch({
      code: 'sublimacao',
      name: 'Sublima??o',
      setup_price: 45,
      handling_price: 1.5,
      max_colors: 4,
      is_active: true,
    });

    expect(data).toEqual({
      codigo: 'SUBLIMACAO',
      nome: 'Sublima??o',
      custo_setup: 45,
      custo_manuseio: 1.5,
      max_cores: 4,
      ativo: true,
    });
  });

  it('nunca envia o id dentro do payload de update', () => {
    const { data } = toTecnicaPriceTablePatch({ id: 'uuid-1', name: 'Laser' });
    expect(data).toEqual({ nome: 'Laser' });
  });

  it('separa os campos sem coluna no banco em vez de gravar em sil?ncio', () => {
    const patch = toTecnicaPriceTablePatch({
      name: 'Bordado',
      estimated_days: 7,
      min_quantity: 50,
    });

    expect(patch.data).toEqual({ nome: 'Bordado' });
    expect(patch.unsupported).toEqual(['estimated_days', 'min_quantity']);
  });

  it('descarta chaves desconhecidas para n?o causar erro 400 no PostgREST', () => {
    const patch = toTecnicaPriceTablePatch({ name: 'DTF', campoInventado: 'x' });
    expect(patch.data).toEqual({ nome: 'DTF' });
    expect(patch.dropped).toEqual(['campoInventado']);
  });

  it('mant?m a mensagem ao admin sobre o que n?o ? persistido', () => {
    expect(TECNICA_FIELD_NOT_PERSISTED_MESSAGE).toMatch(/tabela de pre/i);
  });
});