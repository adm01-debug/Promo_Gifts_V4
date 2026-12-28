select case when ok then 'PASS' else 'FAIL' end || '|' || cenario || '|' || coalesce(detalhe, '') from _res order by n;
