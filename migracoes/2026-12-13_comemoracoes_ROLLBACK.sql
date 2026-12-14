-- Desfaz 2026-12-13_comemoracoes.sql. APAGA as comemorações cadastradas e os avisos de festa.
drop function if exists public.cuidar_avaliacao(uuid);
drop function if exists public.escolher_presente(text, text, text);
drop function if exists public.apagar_comemoracao(uuid);
drop function if exists public.marcar_parabens(uuid);
drop function if exists public.guardar_comemoracao(text, int, text, text, text, int, int, text, boolean);
drop function if exists public.avisar_festa(text, int, text, text, boolean);
drop table if exists public.comemoracoes;
drop table if exists public.presentes_casa;
drop function if exists public.eh_dono(text);
delete from public.avisos where tipo = 'festa';
alter table public.avisos drop constraint if exists avisos_festa_check;
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo = any (array['garcom','conta']));
alter table public.avisos drop column if exists festa;
alter table public.avisos drop column if exists segredo;
alter table public.avaliacoes drop column if exists cuidado_em;
alter table public.operacao_restaurantes drop column if exists plano;
