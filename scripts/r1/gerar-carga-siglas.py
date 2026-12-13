#!/usr/bin/env python3
"""Gera a migration de carga da R1 (PR 2) e o rollback a partir das tabelas do doc 21.

Fonte: _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/21-R1-TABELA-SIGLAS-E-CORES.md
  - secao 4  -> product_families (288 siglas)
  - Anexo B  -> product_family_rules (categoria final -> familia; 377 categorias)
  - secao 5  -> color_variations.promo_abbr (87 abreviacoes)
  - secao 7  -> recomendacoes aplicadas onde a carga precisa escolher (casos 1, 2 e 3)

Uso (somente leitura do doc; escreve 2 arquivos):
  python3 -I scripts/r1/gerar-carga-siglas.py <doc21.md> [--check]

  --check  nao escreve nada: recalcula, confere as contagens e compara com os arquivos que ja estao no repo
           (falha se o SQL versionado nao for exatamente o que o doc gera).

Nenhum acesso a banco. Reproduzivel: mesma entrada, mesma saida (ordem fixa).
"""
import hashlib
import os
import re
import sys

VERSION = "20261219110000"
SLUG = "r1_carga_siglas_e_cores"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MIG = os.path.join(ROOT, "supabase", "migrations", f"{VERSION}_{SLUG}.sql")
RBK = os.path.join(ROOT, "supabase", "rollbacks", f"{VERSION}_rollback.sql")

# Contagens que o proprio doc 21 declara (secao 1 e 6). O script recusa gerar se divergirem.
ESPERADO = {"familias": 288, "cores": 87, "grupos_cor": 18, "categorias": 377}

# Nomes de material_groups (11, banco de 02/12). O script recusa material fora desta lista.
MATERIAL_GROUPS = {
    "Borrachas e Espumas", "Cerâmicas e Porcelanas", "Couros", "Madeiras e Derivados", "Metais",
    "Papéis e Derivados", "Pedras", "Plásticos Flexíveis", "Plásticos Rígidos", "Tecidos", "Vidros",
}

# Secao 7, casos 2 e 3 (recomendacao aplicada): siglas reservadas que NUNCA emitem. Entram como 'desativada'
# (a trava de emissao exige 'aprovada'); a regra categoria->sigla continua carregada para que cada uma das 377
# categorias tenha exatamente uma familia, e o produto nelas cai na fila "sem codigo".
RESERVADAS = {
    "OUT": "caso 2: Outros (placeholder); produto so ganha codigo depois de sair da categoria",
    "VCL": "caso 3: vitrine por cliente (Cresol/Sicoob/Sicredi/Unimed), nao e tipo de produto",
}


def die(msg):
    sys.stderr.write("ERRO: " + msg + "\n")
    sys.exit(1)


def cells(line):
    s = line.strip()
    if not (s.startswith("|") and s.endswith("|")):
        die("linha de tabela invalida: " + line[:80])
    s = s[1:-1]
    out, cur, i = [], "", 0
    while i < len(s):
        if s[i] == "\\" and i + 1 < len(s) and s[i + 1] == "|":
            cur += "|"
            i += 2
            continue
        if s[i] == "|":
            out.append(cur.strip())
            cur = ""
            i += 1
            continue
        cur += s[i]
        i += 1
    out.append(cur.strip())
    return out


def secao(linhas, ini, fim):
    a = [i for i, l in enumerate(linhas) if l.startswith(ini)]
    b = [i for i, l in enumerate(linhas) if l.startswith(fim)]
    if len(a) != 1 or len(b) != 1:
        die(f"secao {ini!r}/{fim!r} nao encontrada uma vez")
    return linhas[a[0] + 1 : b[0]]


def sq(s):
    return "'" + s.replace("'", "''") + "'"


def le_doc(path):
    L = open(path, encoding="utf-8").read().split("\n")

    # ---- secao 4: familias
    fam = []  # (code, name, obs)
    for l in secao(L, "## 4.", "## 5."):
        if not l.startswith("| `"):
            continue
        c = cells(l)
        code = c[0].strip("`")
        fam.append((code, c[1], c[5] if len(c) > 5 else ""))

    # ---- secao 5: cores
    cores = []  # (abbr, nome, grupo, internal_code)
    for l in secao(L, "## 5.", "## 6."):
        if not l.startswith("| `"):
            continue
        c = cells(l)
        cores.append((c[0].strip("`"), c[1], c[2], c[3]))

    # ---- Anexo B: categoria -> familia(s)
    cats = []  # (path, [codes])
    for l in secao(L, "## Anexo B.", "## Anexo C."):
        if not l.startswith("|") or l.startswith("| Categoria") or l.startswith("|---"):
            continue
        c = cells(l)
        codes = re.findall(r"`([A-Z]{3})`", c[2])
        if not codes:
            die("categoria sem familia: " + l[:80])
        cats.append((c[0], codes))
    return fam, cores, cats


def materiais_da_familia(obs):
    """'Separada pelo material do produto (material do corpo = Metais).' -> ['Metais']; fallback -> None."""
    m = re.search(r"material do corpo = ([^)]*)\)", obs)
    if not m:
        return "SEM"  # familia nao separada por material
    txt = m.group(1).strip()
    if txt.startswith("qualquer outro"):
        return None  # fallback (material_group_id NULL)
    nomes = [x.strip() for x in txt.split(" ou ")]
    for n in nomes:
        if n not in MATERIAL_GROUPS:
            die("material fora de material_groups: " + n)
    return nomes


def monta(fam, cores, cats):
    # ---- verificacoes (o que o doc 21 promete na secao 6)
    codes = [f[0] for f in fam]
    if len(codes) != ESPERADO["familias"]:
        die(f"familias: {len(codes)} != {ESPERADO['familias']}")
    if len(set(codes)) != len(codes):
        die("siglas de familia repetidas")
    for c in codes:
        if not re.fullmatch(r"[A-Z]{3}", c):
            die("sigla fora do formato: " + c)
    if len(cores) != ESPERADO["cores"]:
        die(f"cores: {len(cores)} != {ESPERADO['cores']}")
    abbrs = [c[0] for c in cores]
    ics = [c[3] for c in cores]
    if len(set(abbrs)) != len(abbrs):
        die("abreviacoes de cor repetidas")
    if len(set(ics)) != len(ics):
        die("codigo interno de cor repetido")
    for a in abbrs:
        if not re.fullmatch(r"[A-Z]{3}", a):
            die("abreviacao fora do formato: " + a)
    if set(abbrs) & set(codes):
        die("abreviacao de cor igual a sigla de familia: " + str(sorted(set(abbrs) & set(codes))))
    grupos = {c[2] for c in cores}
    if len(grupos) != ESPERADO["grupos_cor"]:
        die(f"grupos de cor: {len(grupos)} != {ESPERADO['grupos_cor']}")
    if len(cats) != ESPERADO["categorias"]:
        die(f"categorias: {len(cats)} != {ESPERADO['categorias']}")
    paths = [c[0] for c in cats]
    if len(set(paths)) != len(paths):
        die("categoria repetida no Anexo B")
    for p in paths:
        if ">" in p.replace(" > ", ""):
            die("nome de categoria com '>' quebra a resolucao por caminho: " + p)
    obs = {f[0]: f[2] for f in fam}
    usadas = set()
    regras = []  # (path, family, material_group|None, priority)
    n_split = 0
    for path, fams in cats:
        for f in fams:
            if f not in obs:
                die(f"familia {f} do Anexo B nao existe na secao 4")
            usadas.add(f)
        if len(fams) == 1:
            if materiais_da_familia(obs[fams[0]]) != "SEM":
                die(f"familia {fams[0]} com material do corpo mas categoria {path} so tem ela")
            regras.append((path, fams[0], None, 100))
            continue
        n_split += 1
        fallback = 0
        for f in fams:
            mats = materiais_da_familia(obs[f])
            if mats == "SEM":
                die(f"categoria {path} com varias familias, mas {f} nao diz o material")
            if mats is None:
                fallback += 1
                regras.append((path, f, None, 200))
            else:
                for m in mats:
                    regras.append((path, f, m, 100))
        if fallback != 1:
            die(f"categoria {path}: esperado 1 fallback (qualquer outro), veio {fallback}")
    if usadas != set(codes):
        die("familias sem nenhuma categoria: " + str(sorted(set(codes) - usadas)))
    chaves = [(r[0], r[2]) for r in regras]
    if len(set(chaves)) != len(chaves):
        die("duas regras para a mesma (categoria, material)")
    for r in RESERVADAS:
        if r not in obs:
            die("sigla reservada inexistente: " + r)
    return regras, n_split


def sql_carga(fam, cores, regras):
    out = []
    w = out.append
    w(f"""-- Migration: {VERSION}_{SLUG}
-- [DDL] R1 - Codigo Promo, PR 2 (cargas): carrega como DADO a tabela de siglas e cores do doc 21. Nao emite codigo.
--
-- Rollback: supabase/rollbacks/{VERSION}_rollback.sql
-- (remove so as linhas que esta migration inseriu; permitido porque nenhum codigo foi emitido; recusa se houver emissao ou sigla aprovada.)
--
-- ATENCAO: a tabela do doc 21 AINDA NAO TEM o "APROVADO" do dono. Por isso a carga e reversivel e inerte:
--   * as {len(fam) - len(RESERVADAS)} siglas entram com status 'proposta' (approved_at/approved_by nulos): a trava do livro
--     (fn_product_code_registry_guard) so deixa emitir sigla 'aprovada', entao NENHUM codigo pode nascer desta carga;
--   * OUT (caso 2) e VCL (caso 3) entram 'desativada' = reservadas, nunca emitem (recomendacao do doc 21, secao 7);
--   * as abreviacoes de cor ficam em color_variations.promo_abbr, que nenhuma tela nem rotina le ainda.
-- Aprovar = UPDATE de status por migration propria (PR de aprovacao), depois do OK do dono. Nada aqui o faz.
--
-- Fonte (gerada por script, reproduzivel): scripts/r1/gerar-carga-siglas.py a partir de
--   _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/21-R1-TABELA-SIGLAS-E-CORES.md (secoes 4, 5 e Anexo B).
-- Contagens: {len(fam)} familias, {len({r[0] for r in regras})} categorias finais ({len(regras)} regras: 2 categorias
--   separadas por material, caso 1), {len(cores)} cores em {ESPERADO['grupos_cor']} grupos.
-- Respeita a trava de imutabilidade da PR 1: nenhuma trigger/constraint e desligada; nenhum produto, variante,
-- contador, livro ou apelido e tocado.

SET LOCAL lock_timeout = '10s';

-- 0. Pre-condicoes: PR 1 aplicada e nada emitido.
DO $$
BEGIN
  IF to_regclass('public.product_families') IS NULL OR to_regclass('public.product_family_rules') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'color_variations' AND column_name = 'promo_abbr') THEN
    RAISE EXCEPTION 'carga recusada: a fundacao da R1 (20261219100000) nao esta aplicada';
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_code_registry)
     OR EXISTS (SELECT 1 FROM public.products WHERE promo_code IS NOT NULL) THEN
    RAISE EXCEPTION 'carga recusada: ja existe codigo Promo emitido';
  END IF;
END $$;

-- 1. Familias (secao 4 do doc 21). Idempotente: ON CONFLICT DO NOTHING.
CREATE TEMP TABLE _r1_familias (code text PRIMARY KEY, name text NOT NULL, status text NOT NULL) ON COMMIT DROP;
INSERT INTO _r1_familias (code, name, status) VALUES""")
    linhas = []
    for code, name, _ in fam:
        st = "desativada" if code in RESERVADAS else "proposta"
        linhas.append(f"  ({sq(code)}, {sq(name)}, {sq(st)})")
    w(",\n".join(linhas) + ";")
    w("""
INSERT INTO public.product_families (code, name, status)
SELECT code, name, status FROM _r1_familias
ON CONFLICT (code) DO NOTHING;

-- 2. Regras categoria final (+ grupo de material) -> sigla (Anexo B). As categorias sao achadas pelo CAMINHO de nomes
--    (ids de producao nao sao conhecidos fora do banco); qualquer caminho nao achado, ambiguo ou grupo de material
--    inexistente ABORTA a migration inteira (nada de carga pela metade).
CREATE TEMP TABLE _r1_regras (path text NOT NULL, family_code text NOT NULL, material_group text, priority integer NOT NULL) ON COMMIT DROP;
INSERT INTO _r1_regras (path, family_code, material_group, priority) VALUES""")
    linhas = []
    for path, f, m, pr in regras:
        linhas.append(f"  ({sq(path)}, {sq(f)}, {sq(m) if m else 'NULL'}, {pr})")
    w(",\n".join(linhas) + ";")
    w("""
DO $$
DECLARE
  v_ruins integer;
BEGIN
  CREATE TEMP TABLE _r1_regras_res ON COMMIT DROP AS
  WITH RECURSIVE arvore AS (
    SELECT c.id, c.name::text AS path
      FROM public.categories c WHERE c.parent_id IS NULL AND c.is_active AND c.deleted_at IS NULL
    UNION ALL
    SELECT c.id, a.path || ' > ' || c.name
      FROM public.categories c JOIN arvore a ON c.parent_id = a.id WHERE c.is_active AND c.deleted_at IS NULL
  )
  SELECT r.path, r.family_code, r.priority, r.material_group,
         (SELECT array_agg(a.id) FROM arvore a WHERE a.path = r.path) AS cat_ids,
         (SELECT array_agg(g.id) FROM public.material_groups g WHERE g.name = r.material_group) AS mg_ids
    FROM _r1_regras r;

  SELECT count(*) INTO v_ruins FROM _r1_regras_res
   WHERE cat_ids IS NULL OR cardinality(cat_ids) <> 1
      OR (material_group IS NOT NULL AND (mg_ids IS NULL OR cardinality(mg_ids) <> 1));
  IF v_ruins > 0 THEN
    RAISE EXCEPTION 'carga recusada: % regra(s) com categoria/grupo de material nao achado ou ambiguo (ex.: %)', v_ruins,
      (SELECT path FROM _r1_regras_res
        WHERE cat_ids IS NULL OR cardinality(cat_ids) <> 1
           OR (material_group IS NOT NULL AND (mg_ids IS NULL OR cardinality(mg_ids) <> 1)) LIMIT 1);
  END IF;
END $$;

INSERT INTO public.product_family_rules (family_code, category_id, material_group_id, priority)
SELECT family_code, cat_ids[1], mg_ids[1], priority FROM _r1_regras_res
ON CONFLICT ON CONSTRAINT product_family_rules_categoria_material_key DO NOTHING;

-- 3. Abreviacoes de cor (secao 5 do doc 21), pelo codigo interno "grupo.variacao". So preenche promo_abbr vazio
--    (ou igual); outra abreviacao ja gravada aborta.
CREATE TEMP TABLE _r1_cores (internal_code text PRIMARY KEY, abbr char(3) NOT NULL UNIQUE, nome text NOT NULL) ON COMMIT DROP;
INSERT INTO _r1_cores (internal_code, abbr, nome) VALUES""")
    linhas = [f"  ({sq(ic)}, {sq(a)}, {sq(n)})" for a, n, g, ic in cores]
    w(",\n".join(linhas) + ";")
    w("""
DO $$
DECLARE
  v_total integer;
  v_achadas integer;
BEGIN
  SELECT count(*) INTO v_total FROM _r1_cores;
  SELECT count(*) INTO v_achadas
    FROM _r1_cores k
   WHERE (SELECT count(*) FROM public.color_variations cv WHERE cv.internal_code = k.internal_code) = 1;
  IF v_achadas <> v_total THEN
    RAISE EXCEPTION 'carga recusada: % de % codigos internos de cor nao existem (ou repetem) em color_variations', v_total - v_achadas, v_total;
  END IF;
  IF EXISTS (SELECT 1 FROM _r1_cores k JOIN public.color_variations cv ON cv.internal_code = k.internal_code
              WHERE cv.promo_abbr IS NOT NULL AND cv.promo_abbr <> k.abbr) THEN
    RAISE EXCEPTION 'carga recusada: ja existe outra abreviacao gravada em color_variations.promo_abbr';
  END IF;
END $$;

UPDATE public.color_variations cv
   SET promo_abbr = k.abbr
  FROM _r1_cores k
 WHERE cv.internal_code = k.internal_code AND cv.promo_abbr IS NULL;

-- 4. Marca "proposta nao aprovada" onde nao ha coluna propria (cores e regras): COMMENT. Nas familias a marca e o
--    status 'proposta' (approved_at nulo). O rollback restaura os comentarios da PR 1.
COMMENT ON TABLE public.product_family_rules IS 'R1: (categoria final + grupo de material) -> sigla. PR 2: carga da PROPOSTA do doc 21 (Anexo B), NAO APROVADA pelo dono; so vale quando a sigla estiver aprovada.';
COMMENT ON COLUMN public.color_variations.promo_abbr IS 'R1: abreviacao de 3 letras da cor Promo, unica por organizacao. PR 2: carga da PROPOSTA do doc 21 (secao 5), NAO APROVADA pelo dono; nenhuma tela ou rotina le este campo ainda.';

-- 5. Pos-checagem (aborta se a carga nao bateu com o doc).
DO $$
DECLARE
  v_fam integer; v_prop integer; v_des integer; v_regras integer; v_cats integer; v_cores integer; v_aprov integer;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE f.status = 'proposta'), count(*) FILTER (WHERE f.status = 'desativada'),
         count(*) FILTER (WHERE f.status = 'aprovada' OR f.approved_at IS NOT NULL)
    INTO v_fam, v_prop, v_des, v_aprov
    FROM public.product_families f WHERE f.code IN (SELECT code FROM _r1_familias);
  SELECT count(*), count(DISTINCT r.category_id) INTO v_regras, v_cats
    FROM public.product_family_rules r JOIN _r1_regras_res x
      ON x.cat_ids[1] = r.category_id AND r.material_group_id IS NOT DISTINCT FROM x.mg_ids[1] AND r.family_code = x.family_code;
  SELECT count(*) INTO v_cores FROM public.color_variations cv JOIN _r1_cores k ON k.internal_code = cv.internal_code AND cv.promo_abbr = k.abbr;
  IF v_fam <> (SELECT count(*) FROM _r1_familias) OR v_aprov <> 0 OR v_des <> """ + str(len(RESERVADAS)) + """
     OR v_regras <> (SELECT count(*) FROM _r1_regras) OR v_cats <> (SELECT count(DISTINCT path) FROM _r1_regras)
     OR v_cores <> (SELECT count(*) FROM _r1_cores) THEN
    RAISE EXCEPTION 'carga nao bateu com o doc 21: familias=% (proposta %, desativada %, aprovada %), regras=% em % categorias, cores=%',
      v_fam, v_prop, v_des, v_aprov, v_regras, v_cats, v_cores;
  END IF;
END $$;
""")
    return "\n".join(out)


def sql_rollback(fam, cores, regras):
    out = []
    w = out.append
    w(f"""-- Rollback de {VERSION}_{SLUG}
-- Remove SO o que a carga inseriu (config de siglas, regras e abreviacoes de cor); nenhum produto, variante, contador,
-- livro ou apelido e tocado. Permitido porque nenhum codigo foi emitido: a trava da PR 1 (fn_product_families_guard)
-- recusa apagar sigla com codigo no livro, e este arquivo recusa antes disso. Nao desliga nenhuma trava.
-- GUARD: se existir codigo emitido OU sigla desta carga ja 'aprovada' pelo dono, NAO reverta: desative a sigla em vez disso.
SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.product_code_registry)
     OR EXISTS (SELECT 1 FROM public.product_code_counters WHERE last_seq > 0)
     OR EXISTS (SELECT 1 FROM public.products WHERE promo_code IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.product_variants WHERE promo_code IS NOT NULL) THEN
    RAISE EXCEPTION 'rollback recusado: ja existe codigo Promo emitido. Desative a sigla em vez de reverter.';
  END IF;
END $$;

CREATE TEMP TABLE _r1_familias (code text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO _r1_familias (code) VALUES""")
    w(",\n".join(f"  ({sq(f[0])})" for f in fam) + ";")
    w("""
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.product_families f JOIN _r1_familias x ON x.code = f.code
              WHERE f.status = 'aprovada' OR f.approved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'rollback recusado: ha sigla desta carga ja aprovada. Desative a sigla em vez de reverter.';
  END IF;
END $$;

CREATE TEMP TABLE _r1_regras (path text NOT NULL, family_code text NOT NULL, material_group text) ON COMMIT DROP;
INSERT INTO _r1_regras (path, family_code, material_group) VALUES""")
    w(",\n".join(f"  ({sq(p)}, {sq(f)}, {sq(m) if m else 'NULL'})" for p, f, m, _ in regras) + ";")
    w("""
-- Regras: so as (categoria, material, sigla) exatas desta carga.
WITH RECURSIVE arvore AS (
  SELECT c.id, c.name::text AS path FROM public.categories c WHERE c.parent_id IS NULL
  UNION ALL
  SELECT c.id, a.path || ' > ' || c.name FROM public.categories c JOIN arvore a ON c.parent_id = a.id
)
DELETE FROM public.product_family_rules pr
 USING _r1_regras r
 JOIN arvore a ON a.path = r.path
 LEFT JOIN public.material_groups g ON g.name = r.material_group
 WHERE pr.category_id = a.id AND pr.family_code = r.family_code AND pr.material_group_id IS NOT DISTINCT FROM g.id;

-- Familias: 'desativada' (OUT, VCL) volta a 'proposta' para a trava da PR 1 deixar apagar (sigla sem uso).
UPDATE public.product_families SET status = 'proposta'
 WHERE code IN (SELECT code FROM _r1_familias) AND status = 'desativada';
DELETE FROM public.product_families WHERE code IN (SELECT code FROM _r1_familias) AND status = 'proposta';

-- Cores: so as (codigo interno, abreviacao) exatas desta carga.
CREATE TEMP TABLE _r1_cores (internal_code text PRIMARY KEY, abbr char(3) NOT NULL) ON COMMIT DROP;
INSERT INTO _r1_cores (internal_code, abbr) VALUES""")
    w(",\n".join(f"  ({sq(ic)}, {sq(a)})" for a, n, g, ic in cores) + ";")
    w("""
UPDATE public.color_variations cv SET promo_abbr = NULL
  FROM _r1_cores k WHERE cv.internal_code = k.internal_code AND cv.promo_abbr = k.abbr;

-- Comentarios da PR 1 de volta.
COMMENT ON TABLE public.product_family_rules IS 'R1: (categoria final + grupo de material) -> sigla. Carga na PR 2.';
COMMENT ON COLUMN public.color_variations.promo_abbr IS 'R1: abreviacao de 3 letras da cor Promo, unica por organizacao. Carga na PR 2.';
""")
    return "\n".join(out)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check = "--check" in sys.argv
    if len(args) != 1:
        die("uso: gerar-carga-siglas.py <doc21.md> [--check]")
    fam, cores, cats = le_doc(args[0])
    regras, n_split = monta(fam, cores, cats)
    mig = sql_carga(fam, cores, regras)
    rbk = sql_rollback(fam, cores, regras)
    resumo = (
        f"familias={len(fam)} (proposta={len(fam) - len(RESERVADAS)}, desativada={len(RESERVADAS)}) "
        f"categorias={len(cats)} regras={len(regras)} (categorias separadas por material={n_split}) "
        f"cores={len(cores)} grupos_cor={len({c[2] for c in cores})} "
        f"siglas_unicas={len({f[0] for f in fam})} abreviacoes_unicas={len({c[0] for c in cores})}"
    )
    if check:
        for p, txt in ((MIG, mig), (RBK, rbk)):
            if not os.path.exists(p) or open(p, encoding="utf-8").read() != txt:
                die("arquivo diferente do que o doc gera: " + p)
        print("OK (arquivos versionados == gerados)", resumo)
        return
    os.makedirs(os.path.dirname(MIG), exist_ok=True)
    os.makedirs(os.path.dirname(RBK), exist_ok=True)
    open(MIG, "w", encoding="utf-8").write(mig)
    open(RBK, "w", encoding="utf-8").write(rbk)
    print(resumo)
    for p in (MIG, RBK):
        print(hashlib.sha256(open(p, "rb").read()).hexdigest(), os.path.relpath(p, ROOT))


if __name__ == "__main__":
    main()
