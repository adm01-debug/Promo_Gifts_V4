#!/usr/bin/env python3
"""Total do orcamento e desconto do item calculados no banco (migration 20270103130000).

Roda contra um PostgreSQL 17 descartavel. Duas formas de conexao:
  - PROMO_TEST_DB_URL: ja aponta para um banco de teste vazio (criado pelo pg-descartavel ou por quem chamou).
  - sem a variavel: sobe um container proprio em Docker (--network none, etiqueta de posse) e o remove no fim.
Nunca le DATABASE_URL nem credencial Supabase.

Os cenarios rodam em transacao revertida (BEGIN ... ROLLBACK): nenhum dado persiste.
Cobre: item alterado junto com a aprovacao (total e refeito), desconto so na linha passa pela trava do
vendedor (limite 10%), desconto de valor no item nao aumenta a linha (negativo), item que muda de orcamento
recalcula origem e destino e duas gravacoes de R$ 0,335 com acrescimo sao resolveidas antes de fechar.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MIGRATION = REPO / 'supabase' / 'migrations' / '20270103130000_total_do_orcamento_linha_a_linha.sql'
ROLLBACK = REPO / 'supabase' / 'rollbacks' / '20270103130000_rollback.sql'
IMAGE = 'postgres:17'
LABEL = 'codex.quote-total-linha-test'

ADMIN = '00000000-0000-0000-0000-000000000001'
SELLER = '00000000-0000-0000-0000-0000000000f1'
Q_CEN1 = '00000000-0000-0000-0000-0000000001c1'
Q_CEN3B = '00000000-0000-0000-0000-0000000001c4'
Q_CEN4 = '00000000-0000-0000-0000-0000000001c3'
Q_CEN5A = '00000000-0000-0000-0000-0000000001c5'
Q_SELLER = '00000000-0000-0000-0000-0000000001f2'
ORG = '00000000-0000-0000-0000-0000000000aa'

FIXTURE = f"""
insert into auth.users (id, email, raw_user_meta_data, created_at, updated_at) values
  ('{ADMIN}', 'admin@teste.local', '{{}}', now(), now()),
  ('{SELLER}', 'vendedor@teste.local', '{{}}', now(), now())
on conflict (id) do nothing;
update auth.users set email = 'admin@teste.local', raw_user_meta_data = '{{}}', updated_at = now() where id = '{ADMIN}';
update auth.users set email = 'vendedor@teste.local', raw_user_meta_data = '{{}}', updated_at = now() where id = '{SELLER}';
insert into public.organizations (id, name, slug) values ('{ORG}', 'Organizacao de teste', 'org-testes') on conflict (id) do nothing;
-- a base viva pode ter orcamentos apontando para estes usuarios: os vinculos antigos saem com triggers
-- desligados, so no fixture, e voltam ao normal no fim do bloco
do $fx$
declare
  v_org_id uuid;
  v_bootstrap uuid;
begin
  -- a base viva tem dados de exemplo: o dono de quem veio o papel e um usuario que ja existe, e a org do
  -- orcamento e a org desses usuarios
  select id into v_org_id from public.organizations
   where id = (select organization_id from public.profiles where organization_id is not null limit 1)
   limit 1;
  if v_org_id is null then
    select id into v_org_id from public.organizations order by created_at nulls last, id limit 1;
  end if;
  if v_org_id is null then
    insert into public.organizations (id, name, slug) values ('{ORG}', 'Organizacao de teste', 'org-testes');
    v_org_id := '{ORG}';
  end if;
  set local session_replication_role = replica;
  delete from public.user_roles where user_id in ('{ADMIN}', '{SELLER}');
  delete from public.profiles where user_id in ('{ADMIN}', '{SELLER}');
  begin
    insert into public.profiles (user_id, organization_id, role) values ('{ADMIN}', v_org_id, 'admin'), ('{SELLER}', v_org_id, 'sales');
  exception when unique_violation then
    update public.profiles set organization_id = v_org_id where user_id in ('{ADMIN}', '{SELLER}');
  end;
  -- a RLS de quotes/quote_items usa user_organizations: sem o vinculo o vendedor nao enxerga o orcamento
  -- e o update nao estoura, so afeta zero linhas
  delete from public.user_organizations where user_id in ('{ADMIN}', '{SELLER}');
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_organizations' and column_name = 'user_id') then
    insert into public.user_organizations (user_id, organization_id, role, created_at, updated_at) values ('{ADMIN}', v_org_id, 'owner', now(), now()), ('{SELLER}', v_org_id, 'member', now(), now());
  end if;
  select granted_by into v_bootstrap from public.user_roles where granted_by is not null limit 1;
  if v_bootstrap is null then
    select id into v_bootstrap from auth.users where id not in ('{ADMIN}', '{SELLER}') order by created_at nulls last, id limit 1;
  end if;
  -- o papel fica em public.user_roles; a coluna antiga role de profiles e so dos fixtures
  update public.profiles set organization_id = v_org_id where user_id in ('{ADMIN}', '{SELLER}');
  insert into public.user_roles (user_id, role, granted_by) values ('{ADMIN}', 'admin', coalesce(v_bootstrap, '{ADMIN}')), ('{SELLER}', 'vendedor', coalesce(v_bootstrap, '{ADMIN}'))
  on conflict (user_id, role) do nothing;
  set local session_replication_role = origin;
end $fx$;
insert into public.seller_discount_limits (user_id, max_discount_percent, approval_required_above) values ('{SELLER}', 10, null) on conflict (user_id) do update set max_discount_percent = excluded.max_discount_percent, approval_required_above = excluded.approval_required_above;
delete from public.seller_discount_limits where user_id = '{ADMIN}';

delete from public.quote_items where id in ('10000000-0000-0000-0000-0000000001c1','10000000-0000-0000-0000-0000000001c4','10000000-0000-0000-0000-0000000001a3','10000000-0000-0000-0000-0000000001b3','10000000-0000-0000-0000-0000000001f2');
delete from public.quotes where id in ('{Q_CEN1}','{Q_CEN3B}','{Q_CEN4}','{Q_SELLER}');

insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) values
  ('{Q_CEN1}', 'ORC-T1', 'Cliente A', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100),
  ('{Q_CEN3B}', 'ORC-T3B', 'Cliente B', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 1.68, 1.68),
  ('{Q_CEN4}', 'ORC-T4', 'Cliente C', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 400, 400),
    ('{Q_SELLER}', 'ORC-TV', 'Cliente E', '{ORG}', 'draft', '{SELLER}', '{SELLER}', 100, 100);

insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) values
  ('10000000-0000-0000-0000-0000000001c1', '{Q_CEN1}', 'Caneca', 'Azul', 10, 10, 100),
  ('10000000-0000-0000-0000-0000000001c4', '{Q_CEN3B}', 'Chaveiro', 'Azul', 1, 1, 1),
  ('10000000-0000-0000-0000-0000000001a3', '{Q_CEN4}', 'Copo A', 'Azul', 1, 200, 200),
  ('10000000-0000-0000-0000-0000000001b3', '{Q_CEN4}', 'Copo B', 'Azul', 1, 200, 200),
  ('10000000-0000-0000-0000-0000000001f2', '{Q_SELLER}', 'Camiseta', 'Azul', 1, 100, 100);
delete from public.quote_item_personalizations where quote_item_id = '10000000-0000-0000-0000-0000000001c4';
insert into public.quote_item_personalizations (quote_item_id, technique_name, total_cost, setup_cost, unit_cost, colors_count, positions_count, area_cm2)
values ('10000000-0000-0000-0000-0000000001c4', 'Gravacao teste', 0.68, 0, 0.68, 1, 1, 10);
update public.quote_items set personalization_cost = 0.68, has_personalization = true where id = '10000000-0000-0000-0000-0000000001c4';
"""


class Db:
    def __init__(self, dsn: str):
        import psycopg
        self.psycopg = psycopg
        self.dsn = dsn

    def conn(self, autocommit: bool):
        return self.psycopg.connect(self.dsn, autocommit=autocommit)

    def run(self, sql: str) -> None:
        with self.conn(True) as c:
            c.execute(sql)


def split_statements(txt: str) -> list[str]:
    stmts: list[str] = []
    buf: list[str] = []
    i = 0
    n = len(txt)
    while i < n:
        if txt[i] == '$':
            j = i + 1
            while j < n and (txt[j].isalnum() or txt[j] == '_'):
                j += 1
            if j < n and txt[j] == '$':
                tag = txt[i:j + 1]
                end = txt.find(tag, j + 1)
                if end > 0:
                    buf.append(txt[i:end + len(tag)])
                    i = end + len(tag)
                    continue
        if txt.startswith('--', i):
            j = txt.find('\n', i)
            j = n if j < 0 else j
            buf.append(txt[i:j])
            i = j
            continue
        if txt[i] == ';':
            s = ''.join(buf).strip()
            buf = []
            if s and any(not l.strip().startswith('--') and l.strip() for l in s.split('\n')):
                stmts.append(s)
        else:
            buf.append(txt[i])
        i += 1
    return stmts


def apply_file(db: Db, path: Path) -> int:
    stmts = split_statements(path.read_text(encoding='utf-8'))
    with db.conn(True) as c:
        for idx, s in enumerate(stmts, 1):
            try:
                c.execute(s)
            except Exception as e:  # noqa: BLE001 - devolve o statement que falhou
                raise RuntimeError(f'{path.name}: statement {idx} falhou: {e}') from e
    return len(stmts)


def scenario(db: Db, who: str, sqls: list[str], quote_ids: list[str]):
    """Roda os statements do cenario como `who`, fecha os gatilhos adiados e desfaz tudo."""
    c = db.conn(False)
    try:
        k = c.cursor()
        k.execute("select set_config('request.jwt.claim.sub', %s, true)", (who,))
        k.execute("select set_config('request.jwt.claims', %s, true)",
                  (json.dumps({'sub': who, 'role': 'authenticated'}),))
        try:
            for s in sqls:
                k.execute(s)
            k.execute('set constraints all immediate')
        except Exception as e:  # noqa: BLE001 - recusa esperada em alguns cenarios
            c.rollback()
            return {'recusado': str(e).split('\n')[0][:160]}
        out = {}
        for qid in quote_ids:
            k.execute("select status, subtotal, discount_amount, total, real_subtotal, real_discount_percent, "
                      "line_discount_amount, discount_approval_status from public.quotes where id = %s", (qid,))
            r = k.fetchone()
            out[qid[-4:]] = [None if v is None else (float(v) if not isinstance(v, str) else v) for v in r]
        return out
    finally:
        c.rollback()
        c.close()


def near(a, b, tol=0.011) -> bool:
    return a is not None and abs(float(a) - float(b)) <= tol


def check_cases(db: Db) -> list[tuple[str, bool, str]]:
    res: list[tuple[str, bool, str]] = []

    def add(name, ok, detail):
        res.append((name, bool(ok), detail))

    # 1. Item 50% no orcamento de 400 + aprovacao na mesma transacao (mesma porta do Champions):
    # o orcamento aprovado tem de acompanhar a linha (400 -> 300, desconto 100).
    r = scenario(db, ADMIN, [
        f"update public.quotes set status = 'sent' where id = '{Q_CEN4}'",
        "update public.quote_items set discount_percentage = 50 where id = '10000000-0000-0000-0000-0000000001a3'",
        f"select * from public.fn_apply_crm_callback('{Q_CEN4}', 'approved', now(), 'Cliente C', null, null, null)",
        f"select * from public.fn_apply_crm_callback('{Q_CEN4}', 'order_created', now(), null, null, null, null)",
    ], [Q_CEN4])
    row = r.get(Q_CEN4[-4:]) or []
    ok = r.get('recusado') is None and len(row) == 8 and row[0] == 'converted' and near(row[1], 400) \
        and near(row[4], 400) and near(row[5], 25) and near(row[6], 100)
    add('item alterado + aprovacao na mesma transacao: total acompanha a linha', ok, json.dumps(r, ensure_ascii=False))

    # 2. Desconto so no item passa pela trava do vendedor: limite 10%. O desconto efetivo e calculado pela
    # migration, entao basta mexer na linha; quem barra e a trava que ve o percentual acima do limite.
    r50 = scenario(db, SELLER, [
        "update public.quote_items set discount_percentage = 50 where id = '10000000-0000-0000-0000-0000000001f2'",
    ], [Q_SELLER])
    add('vendedor (limite 10%) com item a 50% e recusado',
        'recusado' in r50 and 'limite' in r50['recusado'], json.dumps(r50, ensure_ascii=False))
    r5 = scenario(db, SELLER, [
        "update public.quote_items set discount_percentage = 5 where id = '10000000-0000-0000-0000-0000000001f2'",
    ], [Q_SELLER])
    row5 = r5.get(Q_SELLER[-4:]) or []
    add('vendedor com item a 5% e aceito e grava o percentual efetivo',
        r5.get('recusado') is None and len(row5) == 8 and near(row5[5], 5) and near(row5[6], 5),
        json.dumps(r5, ensure_ascii=False))
    rval = scenario(db, SELLER, [
        "update public.quote_items set discount_amount = 30 where id = '10000000-0000-0000-0000-0000000001f2'",
    ], [Q_SELLER])
    add('vendedor com desconto de valor no item acima do limite e recusado',
        'recusado' in rval and 'limite' in rval['recusado'], json.dumps(rval, ensure_ascii=False))

    # 3. Desconto negativo no item nao aumenta a linha.
    rneg = scenario(db, ADMIN, [
        "update public.quote_items set discount_amount = -50 where id = '10000000-0000-0000-0000-0000000001a3'",
    ], [Q_CEN4])
    rowneg = rneg.get(Q_CEN4[-4:]) or []
    add('desconto negativo no item nao aumenta a linha',
        rneg.get('recusado') is None and len(rowneg) == 8 and near(rowneg[1], 400) and near(rowneg[3], 400)
        and near(rowneg[5], 0) and near(rowneg[6], 0),
        json.dumps(rneg, ensure_ascii=False))
    c = db.conn(False)
    k = c.cursor()
    k.execute("select set_config('request.jwt.claim.sub', %s, true)", (ADMIN,))
    k.execute("update public.quote_items set discount_amount = -50 where id = '10000000-0000-0000-0000-0000000001a3'")
    k.execute('set constraints all immediate')
    k.execute("select subtotal from public.quote_items where id = '10000000-0000-0000-0000-0000000001a3'")
    sub = float(k.fetchone()[0])
    c.rollback()
    c.close()
    add('desconto negativo no item mantem o subtotal da linha', near(sub, 200), f'subtotal={sub}')

    # 4. Item que muda de orcamento: origem e destino recalculados.
    rmov = scenario(db, ADMIN, [
        "update public.quote_items set quote_id = '00000000-0000-0000-0000-0000000001c1' "
        "where id = '10000000-0000-0000-0000-0000000001a3'",
    ], [Q_CEN4, Q_CEN1])
    o, d = rmov.get(Q_CEN4[-4:]) or [], rmov.get(Q_CEN1[-4:]) or []
    add('item muda de orcamento: origem fica com 200 e destino com 300',
        rmov.get('recusado') is None and len(o) == 8 and len(d) == 8 and near(o[1], 200) and near(o[4], 200)
        and near(d[1], 300) and near(d[4], 300), json.dumps(rmov, ensure_ascii=False))

    # 5. Duas gravacoes de R$ 0,335 com acrescimo 10%: a soma gravada e a do total (1,49), nao o arredondado de fora.
    rmag = scenario(db, ADMIN, [
        f"update public.quotes set negotiation_markup_percent = 10 where id = '{Q_CEN3B}'",
    ], [Q_CEN3B])
    rowm = rmag.get(Q_CEN3B[-4:]) or []
    add('item 1,00 + gravacao 0,68 com acrescimo 10% fecha em 1,85',
        rmag.get('recusado') is None and len(rowm) == 8 and near(rowm[1], 1.85) and near(rowm[4], 1.68),
        json.dumps(rmag, ensure_ascii=False))

    # 6. Consertos da conferencia (20270103130000).
    # 6a. anon/authenticated nao executam a soma de itens; service_role executa.
    c = db.conn(True)
    k = c.cursor()
    k.execute("select "
        "has_function_privilege('anon', 'public.fn_quote_somar_itens(uuid, numeric)', 'EXECUTE'), "
        "has_function_privilege('authenticated', 'public.fn_quote_somar_itens(uuid, numeric)', 'EXECUTE'), "
        "has_function_privilege('service_role', 'public.fn_quote_somar_itens(uuid, numeric)', 'EXECUTE')")
    pa, pb, ps = k.fetchone()
    c.close()
    add('anon e authenticated nao executam fn_quote_somar_itens; service_role executa',
        pa is False and pb is False and ps is True, f'anon={pa} authenticated={pb} service_role={ps}')

    # 6b. Gestor aprova 15% e a decisao fica gravada; editar depois mantem aprovado.
    q_new = '00000000-0000-0000-0000-0000000002b1'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_new}', 'ORC-TA', 'Cliente F', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100)",
        "update public.quotes set discount_percent = 15 where id = '00000000-0000-0000-0000-0000000002b1'",
        "update public.quotes set discount_approval_status = 'approved' where id = '00000000-0000-0000-0000-0000000002b1'",
        "update public.quotes set notes = 'observacao depois da aprovacao' where id = '00000000-0000-0000-0000-0000000002b1'",
    ], [q_new])
    row = r.get(q_new[-4:]) or []
    add('15% aprovado pelo gestor fica aprovado depois de editar',
        r.get('recusado') is None and len(row) == 8 and row[7] == 'approved' and near(row[5], 15),
        json.dumps(r, ensure_ascii=False))
    q_rej = '00000000-0000-0000-0000-0000000002b2'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_rej}', 'ORC-TR', 'Cliente G', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100)",
        "update public.quotes set discount_percent = 15 where id = '00000000-0000-0000-0000-0000000002b2'",
        "update public.quotes set discount_approval_status = 'rejected' where id = '00000000-0000-0000-0000-0000000002b2'",
        "update public.quotes set notes = 'observacao depois da recusa' where id = '00000000-0000-0000-0000-0000000002b2'",
    ], [q_rej])
    row = r.get(q_rej[-4:]) or []
    add('15% recusado pelo gestor fica recusado depois de editar',
        r.get('recusado') is None and len(row) == 8 and row[7] == 'rejected',
        json.dumps(r, ensure_ascii=False))
    r_sub = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_rej}', 'ORC-TR', 'Cliente G', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100)",
        "update public.quotes set discount_percent = 15 where id = '00000000-0000-0000-0000-0000000002b2'",
        "update public.quotes set discount_percent = 16 where id = '00000000-0000-0000-0000-0000000002b2'",
    ], [q_rej])
    row = r_sub.get(q_rej[-4:]) or []
    add('desconto que sobe de 15% para 16% volta a pending',
        r_sub.get('recusado') is None and len(row) == 8 and row[7] == 'pending',
        json.dumps(r_sub, ensure_ascii=False))

    # 6c. Cabecalho de 2.000 com 150 de desconto e dois itens de 1.000 inseridos um a um: nao marca pending.
    q_two = '00000000-0000-0000-0000-0000000002c1'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_two}', 'ORC-T2', 'Cliente H', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 0, 0)",
        "update public.quotes set discount_amount = 150 where id = '00000000-0000-0000-0000-0000000002c1'",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        "values ('10000000-0000-0000-0000-0000000002c1', '00000000-0000-0000-0000-0000000002c1', 'Item 1', 'Azul', 1, 1000, 1000)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        "values ('10000000-0000-0000-0000-0000000002c2', '00000000-0000-0000-0000-0000000002c1', 'Item 2', 'Azul', 1, 1000, 1000)",
    ], [q_two])
    row = r.get(q_two[-4:]) or []
    add('dois itens de 1.000 com desconto de cabecalho de 150: pending nao fica marcado',
        r.get('recusado') is None and len(row) == 8 and row[7] is None and near(row[1], 2000) and near(row[5], 7.5),
        json.dumps(r, ensure_ascii=False))

    # 6d. Subtotal 100 com acrescimo de 20% e desconto de 15%: o desconto cabe no acrescimo, efetivo 0, sem pending.
    q_mk = '00000000-0000-0000-0000-0000000002d1'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_mk}', 'ORC-TM', 'Cliente I', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100)",
        "update public.quotes set discount_percent = 15, negotiation_markup_percent = 20 where id = '00000000-0000-0000-0000-0000000002d1'",
    ], [q_mk])
    row = r.get(q_mk[-4:]) or []
    add('acrescimo de 20% com desconto de 15% nao passa de zero e nao marca pending',
        r.get('recusado') is None and len(row) == 8 and near(row[5], 0) and row[7] is None,
        json.dumps(r, ensure_ascii=False))

    # 6e. Tirar o ultimo desconto de linha zera o desconto de linha e o percentual efetivo no cabecalho.
    r = scenario(db, ADMIN, [
        "update public.quote_items set discount_percentage = 50 where id = '10000000-0000-0000-0000-0000000001a3'",
        "update public.quote_items set discount_percentage = 0 where id = '10000000-0000-0000-0000-0000000001a3'",
    ], [Q_CEN4])
    row = r.get(Q_CEN4[-4:]) or []
    add('tirar o ultimo desconto de linha zera line_discount_amount e real_discount_percent',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 400) and near(row[5], 0) and near(row[6], 0),
        json.dumps(r, ensure_ascii=False))

    # 6f. Duas gravacoes de 10,06 com acrescimo de 10%: cada uma arredonda com o acrescimo (11,07 + 11,07 = 22,14).
    q_two = '00000000-0000-0000-0000-0000000002f1'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total, negotiation_markup_percent) "
        f"values ('00000000-0000-0000-0000-0000000002f9', 'ORC-TG', 'Cliente J', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 0, 0, 10)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal, has_personalization, personalization_cost) "
        "values ('10000000-0000-0000-0000-0000000002f1', '00000000-0000-0000-0000-0000000002f9', 'Caneca G', 'Azul', 1, 0, 0, true, 20.12)",
        "insert into public.quote_item_personalizations (quote_item_id, technique_name, total_cost, setup_cost, unit_cost, colors_count, positions_count, area_cm2) "
        "values ('10000000-0000-0000-0000-0000000002f1', 'Gravacao A', 10.06, 0, 10.06, 1, 1, 10)",
        "insert into public.quote_item_personalizations (quote_item_id, technique_name, total_cost, setup_cost, unit_cost, colors_count, positions_count, area_cm2) "
        "values ('10000000-0000-0000-0000-0000000002f1', 'Gravacao B', 10.06, 0, 10.06, 1, 1, 10)",
    ], ['00000000-0000-0000-0000-0000000002f9'])
    row = r.get('02f9') or []
    add('duas gravacoes de 10,06 com acrescimo de 10% fecham em 22,14',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 22.14),
        json.dumps(r, ensure_ascii=False))

    # 6g. Reduzir o orcamento (cabecalho de 2.000 para 1.000 chega antes dos dois itens de 1.000):
    # nao existe desconto; real acompanha o subtotal reduzido e nao fica pending.
    q_red = '00000000-0000-0000-0000-0000000002a1'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_red}', 'ORC-TR1', 'Cliente K', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 2000, 2000)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        "values ('10000000-0000-0000-0000-0000000002a1', '00000000-0000-0000-0000-0000000002a1', 'Item 1', 'Azul', 1, 1000, 1000)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        "values ('10000000-0000-0000-0000-0000000002a2', '00000000-0000-0000-0000-0000000002a1', 'Item 2', 'Azul', 1, 1000, 1000)",
        "update public.quotes set subtotal = 1000, total = 1000 where id = '00000000-0000-0000-0000-0000000002a1'",
        "update public.quote_items set unit_price = 500, subtotal = 500 where id = '10000000-0000-0000-0000-0000000002a1'",
        "update public.quote_items set unit_price = 500, subtotal = 500 where id = '10000000-0000-0000-0000-0000000002a2'",
    ], [q_red])
    row = r.get(q_red[-4:]) or []
    add('reduzir orcamento de 2.000 para 1.000 sem desconto: real acompanha e nao marca pending',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 1000) and near(row[4], 1000)
        and near(row[5], 0) and row[7] is None,
        json.dumps(r, ensure_ascii=False))

    # 6g2. Vendedor com limite de 10%, cabecalho de 2.000 com desconto de R$ 150 (7,5%) e dois itens de
    # 1.000 gravados um por vez na mesma transacao: no meio da gravacao a soma ainda nao fecha, o desconto
    # nao e comparado com o primeiro item e a gravacao inteira sai com 7,5% e total 1.850, sem pending.
    q_parc = '00000000-0000-0000-0000-0000000002a5'
    r = scenario(db, SELLER, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, "
        f"subtotal, total, discount_amount) values ('{q_parc}', 'ORC-TP', 'Cliente P', '{ORG}', 'draft', '{SELLER}', "
        f"'{SELLER}', 2000, 1850, 150)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        f"values ('10000000-0000-0000-0000-0000000002a5', '{q_parc}', 'Item P1', 'Azul', 1, 1000, 1000)",
        "insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        f"values ('10000000-0000-0000-0000-0000000002a6', '{q_parc}', 'Item P2', 'Azul', 1, 1000, 1000)",
    ], [q_parc])
    row = r.get(q_parc[-4:]) or []
    add('vendedor com dois itens de 1.000 na mesma transacao grava o desconto permitido de 7,5%',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 2000) and near(row[2], 150)
        and near(row[3], 1850) and near(row[5], 7.5) and row[7] is None,
        json.dumps(r, ensure_ascii=False))

    # 6h. Criar sem itens com acrescimo de 20%, subtotal 1.200 e desconto de R$ 180: o real e 1.000, o efetivo
    # nao passa de zero e nada fica pending.
    q_mk2 = '00000000-0000-0000-0000-0000000002a2'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, "
        f"subtotal, total, negotiation_markup_percent, discount_amount) values ('{q_mk2}', 'ORC-TM2', 'Cliente L', "
        f"'{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 1200, 1020, 20, 180)",
    ], [q_mk2])
    row = r.get(q_mk2[-4:]) or []
    add('criar com acrescimo de 20% e desconto de R$ 180: real 1.000, efetivo 0 e nada pending',
        r.get('recusado') is None and len(row) == 8 and near(row[4], 1000) and near(row[5], 0)
        and row[7] is None,
        json.dumps(r, ensure_ascii=False))

    # 6i. Orcamento aprovado numa transacao anterior: editar, apagar ou mover item nao regrava subtotal,
    # desconto nem total.
    q_fix = '00000000-0000-0000-0000-0000000002a3'
    i1, i2 = '10000000-0000-0000-0000-0000000002a3', '10000000-0000-0000-0000-0000000002a4'
    q_dst = '00000000-0000-0000-0000-0000000002a4'
    c = db.conn(False)
    try:
        k = c.cursor()
        k.execute("select set_config('request.jwt.claim.sub', %s, true)", (ADMIN,))
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
                  f"values ('{q_fix}', 'ORC-TF', 'Cliente M', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 200, 200)")
        k.execute("insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
                  f"values ('{i1}', '{q_fix}', 'Item F1', 'Azul', 1, 100, 100), ('{i2}', '{q_fix}', 'Item F2', 'Azul', 1, 100, 100)")
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
                  f"values ('{q_dst}', 'ORC-TD', 'Cliente N', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 0, 0)")
        k.execute(f"update public.quotes set status = 'sent' where id = '{q_fix}'")
        k.execute('set constraints all immediate')
        k.execute(f"select * from public.fn_apply_crm_callback('{q_fix}', 'approved', now(), 'Cliente M', null, null, null)")
        k.execute('set constraints all immediate')
        c.commit()
        before = {}
        for qid in (q_fix, q_dst):
            k.execute("select subtotal, discount_amount, total from public.quotes where id = %s", (qid,))
            before[qid] = tuple(float(v) for v in k.fetchone())
        c.commit()
        steps = []
        for label, sql in (
            ('editar', f"update public.quote_items set unit_price = 150, subtotal = 150 where id = '{i1}'"),
            ('apagar', f"delete from public.quote_items where id = '{i2}'"),
            ('mover', f"update public.quote_items set quote_id = '{q_dst}' where id = '{i1}'"),
        ):
            got = {}
            try:
                k.execute(sql)
                k.execute('set constraints all immediate')
                for qid in (q_fix, q_dst):
                    k.execute("select subtotal, discount_amount, total from public.quotes where id = %s", (qid,))
                    got[qid] = tuple(float(v) for v in k.fetchone())
            except Exception as e:  # noqa: BLE001
                got = {'recusado': str(e).split('\n')[0][:160]}
            c.rollback()
            steps.append({'passo': label, 'recusado': got.get('recusado'),
                          'fix': list(got.get(q_fix, ())), 'dst': list(got.get(q_dst, ()))})
        add('orcamento aprovado em transacao anterior: editar, apagar ou mover item nao muda subtotal, desconto nem total',
            before[q_fix] == (200.0, 0.0, 200.0) and before[q_dst] == (0.0, 0.0, 0.0),
            json.dumps({'antes': {'fix': list(before[q_fix]), 'dst': list(before[q_dst])}, 'passos': steps}, ensure_ascii=False))
    finally:
        c.rollback()
        c.close()
        with db.conn(True) as c2:
            c2.execute("set session_replication_role = replica")
            c2.execute(f"delete from public.quote_items where id in ('{i1}', '{i2}')")
            c2.execute(f"delete from public.quotes where id in ('{q_fix}', '{q_dst}')")
            c2.execute("set session_replication_role = origin")

    # 6j. Apagar o unico item de orcamento aberto, com desconto em percentual e frete fob_pre: subtotal 0,
    # total igual ao frete e nenhum nulo.
    q_j = '00000000-0000-0000-0000-0000000003a1'
    i_j = '10000000-0000-0000-0000-0000000003a1'
    c = db.conn(False)
    try:
        k = c.cursor()
        k.execute("select set_config('request.jwt.claim.sub', %s, true)", (ADMIN,))
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total, "
                  f"discount_percent, discount_amount, shipping_type, shipping_cost) "
                  f"values ('{q_j}', 'ORC-TJ', 'Cliente P', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 90, 10, 10, 'fob_pre', 25)")
        k.execute("insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
                  f"values ('{i_j}', '{q_j}', 'Item J', 'Azul', 1, 100, 100)")
        k.execute(f"delete from public.quote_items where id = '{i_j}'")
        k.execute('set constraints all immediate')
        k.execute("select subtotal, discount_amount, total from public.quotes where id = %s", (q_j,))
        row = k.fetchone()
    finally:
        c.rollback()
        c.close()
    add('apagar o unico item com desconto em percentual: subtotal 0, total igual ao frete e nada nulo',
        all(v is not None for v in row) and near(row[0], 0) and near(row[1], 0) and near(row[2], 25),
        json.dumps({'subtotal': None if row[0] is None else float(row[0]), 'desconto': None if row[1] is None else float(row[1]),
                    'total': None if row[2] is None else float(row[2])}, ensure_ascii=False))

    # 6k. O mesmo com desconto em valor: a linha cai a zero e o total nao fica negativo. O desconto de
    # cabecalho em valor fica como estava (quem zerou foi o item, nao o desconto).
    q_k = '00000000-0000-0000-0000-0000000003a2'
    i_k = '10000000-0000-0000-0000-0000000003a2'
    c = db.conn(False)
    try:
        k = c.cursor()
        k.execute("select set_config('request.jwt.claim.sub', %s, true)", (ADMIN,))
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
                  f"values ('{q_k}', 'ORC-TK', 'Cliente Q', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100)")
        k.execute("insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
                  f"values ('{i_k}', '{q_k}', 'Item K', 'Azul', 1, 100, 100)")
        k.execute(f"update public.quotes set discount_amount = 100 where id = '{q_k}'")
        k.execute(f"delete from public.quote_items where id = '{i_k}'")
        k.execute('set constraints all immediate')
        k.execute("select subtotal, discount_amount, total from public.quotes where id = %s", (q_k,))
        row = k.fetchone()
    finally:
        c.rollback()
        c.close()
    add('apagar o unico item com desconto em valor: subtotal 0, total 0 e nada nulo',
        all(v is not None for v in row) and near(row[0], 0) and near(row[1], 100) and near(row[2], 0),
        json.dumps({'subtotal': None if row[0] is None else float(row[0]), 'desconto': None if row[1] is None else float(row[1]),
                    'total': None if row[2] is None else float(row[2])}, ensure_ascii=False))

    # 6l. Mover o unico item para outro orcamento: o de origem fica vazio (0/0/0) e o destino recebe o valor.
    q_l = '00000000-0000-0000-0000-0000000003a3'
    i_l = '10000000-0000-0000-0000-0000000003a3'
    q_ld = '00000000-0000-0000-0000-0000000003a4'
    c = db.conn(False)
    try:
        k = c.cursor()
        k.execute("select set_config('request.jwt.claim.sub', %s, true)", (ADMIN,))
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total, "
                  f"discount_percent, discount_amount) "
                  f"values ('{q_l}', 'ORC-TL', 'Cliente R', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 90, 10, 10)")
        k.execute(f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
                  f"values ('{q_ld}', 'ORC-TLD', 'Cliente S', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 0, 0)")
        k.execute("insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
                  f"values ('{i_l}', '{q_l}', 'Item L', 'Azul', 1, 100, 100)")
        k.execute(f"update public.quote_items set quote_id = '{q_ld}' where id = '{i_l}'")
        k.execute('set constraints all immediate')
        rows = {}
        for qid in (q_l, q_ld):
            k.execute("select subtotal, discount_amount, total from public.quotes where id = %s", (qid,))
            rows[qid[-4:]] = [None if v is None else float(v) for v in k.fetchone()]
    finally:
        c.rollback()
        c.close()
    add('mover o unico item para outro orcamento: origem 0/0/0, destino 100/0/100 e nada nulo',
        all(v is not None for v in rows['03a3']) and all(v is not None for v in rows['03a4'])
        and near(rows['03a3'][0], 0) and near(rows['03a3'][1], 0) and near(rows['03a3'][2], 0)
        and near(rows['03a4'][0], 100) and near(rows['03a4'][1], 0) and near(rows['03a4'][2], 100),
        json.dumps(rows, ensure_ascii=False))

    # 6m. Orcamento aberto gravado com o subtotal certo e o total errado (o cabecalho chegou antes dos
    # itens): o fim da transacao confere total e desconto e corrige o que veio errado do cliente.
    q_m = '00000000-0000-0000-0000-0000000003a5'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total) "
        f"values ('{q_m}', 'ORC-TM', 'Cliente T', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 50)",
        f"insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        f"values ('10000000-0000-0000-0000-0000000003a5', '{q_m}', 'Item M', 'Azul', 1, 100, 100)",
    ], [q_m])
    row = r.get(q_m[-4:]) or []
    add('orcamento aberto com subtotal certo e total errado: total confere com a conta',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 100) and near(row[2], 0) and near(row[3], 100),
        json.dumps(r, ensure_ascii=False))

    # 6n. Frete fob_pre fora do total enviado pelo cliente: o total confere com subtotal - desconto + frete.
    q_n = '00000000-0000-0000-0000-0000000003a6'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total, "
        f"shipping_type, shipping_cost) values ('{q_n}', 'ORC-TN', 'Cliente U', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100, 'fob_pre', 30)",
        f"insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        f"values ('10000000-0000-0000-0000-0000000003a6', '{q_n}', 'Item N', 'Azul', 1, 100, 100)",
    ], [q_n])
    row = r.get(q_n[-4:]) or []
    add('orcamento aberto com frete pre-negociado: total inclui o frete',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 100) and near(row[3], 130),
        json.dumps(r, ensure_ascii=False))

    # 6o. discount_percent 10 com discount_amount 0: o desconto efetivo e 10 e o total e 90.
    q_o = '00000000-0000-0000-0000-0000000003a7'
    r = scenario(db, ADMIN, [
        f"insert into public.quotes (id, quote_number, client_name, organization_id, status, seller_id, created_by, subtotal, total, "
        f"discount_percent, discount_amount) values ('{q_o}', 'ORC-TO', 'Cliente V', '{ORG}', 'draft', '{ADMIN}', '{ADMIN}', 100, 100, 10, 0)",
        f"insert into public.quote_items (id, quote_id, product_name, color_name, quantity, unit_price, subtotal) "
        f"values ('10000000-0000-0000-0000-0000000003a7', '{q_o}', 'Item O', 'Azul', 1, 100, 100)",
    ], [q_o])
    row = r.get(q_o[-4:]) or []
    add('orcamento aberto com percentual 10 e valor 0: desconto 10 e total 90',
        r.get('recusado') is None and len(row) == 8 and near(row[1], 100) and near(row[2], 10) and near(row[3], 90),
        json.dumps(r, ensure_ascii=False))

    return res


def run_against(dsn: str, output: Path) -> int:
    db = Db(dsn)
    with db.conn(True) as c:
        c.execute(FIXTURE)
    n1 = apply_file(db, MIGRATION)
    n2 = apply_file(db, MIGRATION)  # reaplicavel
    cases = check_cases(db)
    rb = apply_file(db, ROLLBACK)
    rb2 = apply_file(db, ROLLBACK)  # desfazer duas vezes
    with db.conn(True) as c:
        k = c.cursor()
        k.execute("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in "
                  "('fn_quote_somar_itens','fn_quote_recalcular_totais','fn_quote_recalcular_se_fechou',"
                  "'fn_quotes_recalc_no_fim','fn_quotes_recalc_from_header')")
        left = k.fetchone()[0]
    apply_file(db, MIGRATION)  # volta a versao nova depois de desfazer
    cases.append(('desfazer nao deixa funcoes da migration (dirigido)', left == 0, f'restantes={left}'))
    passed = sum(1 for _, ok, _ in cases if ok)
    summary = {
        'suite': 'quote-total-linha',
        'postgres': '17',
        'migration': MIGRATION.name,
        'statementsMigration': n1,
        'statementsRollback': rb,
        'reaplicacao': n2 == n1 and rb2 == rb,
        'tests': len(cases),
        'passed': passed,
        'failed': len(cases) - passed,
        'cases': [{'nome': n, 'ok': ok, 'saida': d} for n, ok, d in cases],
    }
    (output / 'sql-test-results.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    for n, ok, d in cases:
        print(('PASS ' if ok else 'FAIL ') + n + ' | ' + d[:300], flush=True)
    print(json.dumps({k: v for k, v in summary.items() if k != 'cases'}, ensure_ascii=False), flush=True)
    return 0 if passed == len(cases) and summary['reaplicacao'] else 1


def run_in_container(output: Path) -> int:
    selectors = ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH')
    env = {key: value for key, value in os.environ.items() if key not in selectors}

    def docker(*args, **kwargs):
        return subprocess.run(['docker'] + list(args), env=env, text=True, capture_output=True, **kwargs)

    if docker('info', '--format', '{{.ServerVersion}}').returncode:
        print('quote-total-linha: docker indisponivel; defina PROMO_TEST_DB_URL ou rode com Docker', file=sys.stderr)
        return 1
    token = uuid.uuid4().hex
    name = 'quote-total-linha-test-' + token[:12]
    started = docker('run', '--pull=missing', '--name', name, '--label', LABEL + '=' + token,
                     '--network', 'none', '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--detach', IMAGE)
    if started.returncode:
        print('falha ao subir postgres descartavel: ' + started.stderr, file=sys.stderr)
        return 1
    cid = started.stdout.strip()
    try:
        marker = 'PostgreSQL init process complete; ready for start up.'
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            logs = docker('logs', cid)
            if marker in (logs.stdout + logs.stderr):
                probe = docker('exec', cid, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres', '-c', 'SELECT 1')
                if probe.returncode == 0 and probe.stdout.strip() == '1':
                    break
            time.sleep(0.25)
        else:
            raise RuntimeError('PostgreSQL descartavel nao subiu em 60s')
        port = docker('port', cid, '5432/tcp').stdout.strip().rsplit(':', 1)[-1]
        dsn = f'postgresql://postgres@127.0.0.1:{port}/postgres'
        return run_against(dsn, output)
    finally:
        inspected = docker('inspect', '--format', '{{json .Config.Labels}}', cid)
        labels = json.loads(inspected.stdout or '{}') if inspected.returncode == 0 else {}
        if labels.get(LABEL) == token:
            docker('rm', '--force', '--volumes', cid)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=Path('work/quote-total-linha-sql'))
    args = parser.parse_args()
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    dsn = os.environ.get('PROMO_TEST_DB_URL')
    if dsn:
        return run_against(dsn, output)
    try:
        return run_in_container(output)
    except Exception as e:  # noqa: BLE001
        print('quote-total-linha: ' + str(e), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())