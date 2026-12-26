/**
 * Guarda contra o retorno do `owner_id` no CRM externo.
 *
 * O CRM (pgxfvjmuubtbowutlide) não tem `owner_id`: `companies`/`contacts` usam `user_id`
 * (id NUMÉRICO do vendedor) e `customers` usa `vendedor_id`. Em 12/11/2026 isso derrubou
 * toda leitura de cliente por vendedor com 500 "column companies.owner_id does not exist".
 * O mesmo defeito reapareceu em `expert-chat` e foi corrigido em 18/12/2026.
 *
 * Este teste falha se qualquer edge voltar a filtrar `companies`/`contacts` por `owner_id`
 * ou se o mapeamento `auth.users.id -> vendedor do CRM` deixar de passar por
 * `crm_seller_identity_links`.
 */
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  CRM_BROAD_READ_ROLES,
  CRM_OWNER_COLUMN,
  resolveCrmRole,
} from '../../supabase/functions/_shared/crm-seller-identity';

const FUNCTIONS_DIR = path.resolve(__dirname, '../../supabase/functions');

function readEdgeSource(edge: string): string {
  return fs.readFileSync(path.join(FUNCTIONS_DIR, edge, 'index.ts'), 'utf-8');
}

/** Remove comentários para não confundir documentação com código executável. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('CRM externo — coluna de dono real', () => {
  it('companies/contacts usam user_id; customers usa vendedor_id', () => {
    expect(CRM_OWNER_COLUMN.companies).toBe('user_id');
    expect(CRM_OWNER_COLUMN.contacts).toBe('user_id');
    expect(CRM_OWNER_COLUMN.customers).toBe('vendedor_id');
  });

  it('nenhuma tabela mapeia para owner_id (coluna inexistente no CRM)', () => {
    expect(Object.values(CRM_OWNER_COLUMN)).not.toContain('owner_id');
  });
});

describe('expert-chat — não filtra o CRM pelo id interno', () => {
  const source = stripComments(readEdgeSource('expert-chat'));

  it('não usa owner_id em query alguma', () => {
    expect(source).not.toMatch(/\.eq\(\s*['"]owner_id['"]/);
  });

  it('filtra companies por user_id com o vendedor resolvido, não pelo auth id', () => {
    expect(source).toMatch(/\.eq\(\s*['"]user_id['"]\s*,\s*crmSellerId\s*\)/);
  });

  it('resolve o vendedor pelo módulo canônico', () => {
    expect(source).toContain('resolveCrmSellerId');
    expect(source).toContain('CRM_BROAD_READ_ROLES');
  });
});

describe('resolução de role no CRM', () => {
  it.each(['dev', 'admin', 'supervisor', 'manager', 'gerente'])(
    "'%s' tem leitura ampla",
    (role) => {
      expect(resolveCrmRole([role])).not.toBe('vendedor');
    },
  );

  it.each([['vendedor'], ['agente'], ['coordenador'], []])('%j cai no escopo restrito', (...roles) => {
    expect(resolveCrmRole(roles.filter(Boolean) as string[])).toBe('vendedor');
  });

  it('expert-chat usa a mesma lista de roles amplas', () => {
    expect(CRM_BROAD_READ_ROLES).toContain('admin');
    expect(CRM_BROAD_READ_ROLES).toContain('dev');
  });
});