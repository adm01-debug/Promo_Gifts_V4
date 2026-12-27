-- _fim.sql: impressão do resultado, uma linha por verificação: STATUS|fornecedor|cenário|detalhe
\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario,
       left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400)
FROM _res ORDER BY n;
