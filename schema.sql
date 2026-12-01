-- ===================================================================
-- VENTAPEL — Sistema de Solicitacao de Compra (SOC)
-- Banco: PostgreSQL (Supabase)
-- Como rodar: Supabase > SQL Editor > New query > cole tudo > Run
-- ===================================================================

-- ---------- 1. TABELAS ----------

create table if not exists soc_contador (
  ano    int primary key,
  ultimo int not null default 0
);

create table if not exists itens_catalogo (
  id               bigserial primary key,
  codigo           text,
  descricao        text not null,
  categoria        text not null default 'Outros',
  especificacao    text not null,
  unidade          text not null default 'UN',
  fornecedor_usual text,
  ativo            boolean not null default true,
  criado_em        timestamptz not null default now()
);

create table if not exists socs (
  id               bigserial primary key,
  numero           text unique not null,
  aberta_em        timestamptz not null default now(),
  solicitante_nome text not null,
  matricula        text,
  setor            text not null,
  turno            text,
  contato          text,
  equipamento      text,
  tag              text,
  tipo_demanda     text not null default 'Corretiva',
  criticidade      text not null default 'Normal',
  justificativa    text,
  prazo_desejado   date,
  status           text not null default 'Solicitada',
  status_desde     timestamptz not null default now(),

  motivo_rejeicao  text,
  cotacao_unica_justificativa text,
  oc_numero        text,
  oc_fornecedor    text,
  oc_valor_total   numeric(14,2),
  oc_aprovador     text,
  oc_aprovada_em   timestamptz,
  pedido_enviado_em timestamptz,
  fornecedor_confirmou_em timestamptz,
  transportadora   text,
  despachado_em    timestamptz,
  previsao_entrega date,
  recebido_em      timestamptz,
  recebido_por     text,
  nf_numero        text,
  divergencia      text,

  atualizado_em    timestamptz not null default now()
);

create table if not exists soc_itens (
  id           bigserial primary key,
  soc_id       bigint not null references socs(id) on delete cascade,
  item_id      bigint references itens_catalogo(id),
  descricao    text not null,
  especificacao text,
  quantidade   numeric(12,2) not null,
  unidade      text not null default 'UN',
  observacao   text
);

create table if not exists cotacoes (
  id                 bigserial primary key,
  soc_id             bigint not null references socs(id) on delete cascade,
  fornecedor         text not null,
  preco_unitario     numeric(14,2),
  prazo_dias         int,
  condicao_pagamento text,
  frete              numeric(14,2) default 0,
  vencedora          boolean not null default false,
  observacao         text,
  criado_em          timestamptz not null default now()
);

create table if not exists historico (
  id              bigserial primary key,
  soc_id          bigint not null references socs(id) on delete cascade,
  status_anterior text,
  status_novo     text not null,
  usuario         text,
  comentario      text,
  criado_em       timestamptz not null default now()
);

create table if not exists comentarios (
  id        bigserial primary key,
  soc_id    bigint not null references socs(id) on delete cascade,
  autor     text,
  texto     text not null,
  criado_em timestamptz not null default now()
);

-- Fila de pedidos de cadastro de item novo (vem do formulario publico)
create table if not exists pedidos_item_novo (
  id            bigserial primary key,
  descricao     text not null,
  especificacao text,
  quantidade    numeric(12,2),
  unidade       text,
  solicitante   text,
  setor         text,
  status        text not null default 'Pendente',
  criado_em     timestamptz not null default now()
);

create index if not exists idx_socs_status on socs(status);
create index if not exists idx_socs_aberta on socs(aberta_em desc);
create index if not exists idx_itens_soc on soc_itens(soc_id);

-- ---------- 2. SEGURANCA (RLS) ----------
-- Anonimo: NAO le SOCs. Apenas le catalogo e executa a funcao de abertura.
-- Autenticado (comprador): acesso total.

alter table socs             enable row level security;
alter table soc_itens        enable row level security;
alter table cotacoes         enable row level security;
alter table historico        enable row level security;
alter table comentarios      enable row level security;
alter table itens_catalogo   enable row level security;
alter table pedidos_item_novo enable row level security;
alter table soc_contador     enable row level security;

drop policy if exists "catalogo_publico"       on itens_catalogo;
drop policy if exists "catalogo_comprador"     on itens_catalogo;
drop policy if exists "socs_comprador"         on socs;
drop policy if exists "itens_comprador"        on soc_itens;
drop policy if exists "cotacoes_comprador"     on cotacoes;
drop policy if exists "historico_comprador"    on historico;
drop policy if exists "comentarios_comprador"  on comentarios;
drop policy if exists "pedidos_comprador"      on pedidos_item_novo;
drop policy if exists "contador_comprador"     on soc_contador;

create policy "catalogo_publico" on itens_catalogo
  for select to anon using (ativo = true);

create policy "catalogo_comprador" on itens_catalogo
  for all to authenticated using (true) with check (true);

create policy "socs_comprador" on socs
  for all to authenticated using (true) with check (true);

create policy "itens_comprador" on soc_itens
  for all to authenticated using (true) with check (true);

create policy "cotacoes_comprador" on cotacoes
  for all to authenticated using (true) with check (true);

create policy "historico_comprador" on historico
  for all to authenticated using (true) with check (true);

create policy "comentarios_comprador" on comentarios
  for all to authenticated using (true) with check (true);

create policy "pedidos_comprador" on pedidos_item_novo
  for all to authenticated using (true) with check (true);

create policy "contador_comprador" on soc_contador
  for all to authenticated using (true) with check (true);

-- ---------- 3. FUNCAO QUE O FORMULARIO PUBLICO USA ----------
-- security definer: o anonimo nao ganha acesso a tabela socs,
-- apenas executa esta rotina fechada.

create or replace function abrir_soc(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ano    int := extract(year from now())::int;
  v_seq    int;
  v_numero text;
  v_id     bigint;
  v_itens  jsonb := coalesce(p->'itens', '[]'::jsonb);
  v_item   jsonb;
  v_pend   jsonb;
  v_prazos text[];
begin
  if coalesce(trim(p->>'solicitante_nome'), '') = '' then
    raise exception 'Informe o nome do solicitante';
  end if;
  if coalesce(trim(p->>'setor'), '') = '' then
    raise exception 'Informe o setor';
  end if;
  if jsonb_array_length(v_itens) = 0 then
    raise exception 'Informe ao menos um item';
  end if;

  insert into soc_contador (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = soc_contador.ultimo + 1
  returning ultimo into v_seq;

  v_numero := 'SOC-' || v_ano::text || '-' || lpad(v_seq::text, 4, '0');

  insert into socs (
    numero, solicitante_nome, matricula, setor, turno, contato,
    equipamento, tag, tipo_demanda, criticidade, justificativa, prazo_desejado
  ) values (
    v_numero,
    trim(p->>'solicitante_nome'),
    nullif(trim(coalesce(p->>'matricula','')), ''),
    trim(p->>'setor'),
    nullif(trim(coalesce(p->>'turno','')), ''),
    nullif(trim(coalesce(p->>'contato','')), ''),
    nullif(trim(coalesce(p->>'equipamento','')), ''),
    nullif(trim(coalesce(p->>'tag','')), ''),
    coalesce(nullif(trim(coalesce(p->>'tipo_demanda','')), ''), 'Corretiva'),
    coalesce(nullif(trim(coalesce(p->>'criticidade','')), ''), 'Normal'),
    nullif(trim(coalesce(p->>'justificativa','')), ''),
    nullif(p->>'prazo_desejado','')::date
  ) returning id into v_id;

  for v_item in select * from jsonb_array_elements(v_itens) loop
    insert into soc_itens (soc_id, item_id, descricao, especificacao, quantidade, unidade, observacao)
    values (
      v_id,
      nullif(v_item->>'item_id','')::bigint,
      trim(v_item->>'descricao'),
      nullif(trim(coalesce(v_item->>'especificacao','')), ''),
      greatest(coalesce((v_item->>'quantidade')::numeric, 1), 0.01),
      coalesce(nullif(trim(coalesce(v_item->>'unidade','')), ''), 'UN'),
      nullif(trim(coalesce(v_item->>'observacao','')), '')
    );
  end loop;

  -- Item que nao existe no catalogo entra na fila de cadastro
  for v_pend in
    select * from jsonb_array_elements(coalesce(p->'itens_novos', '[]'::jsonb))
  loop
    insert into pedidos_item_novo (descricao, especificacao, quantidade, unidade, solicitante, setor)
    values (
      trim(v_pend->>'descricao'),
      nullif(trim(coalesce(v_pend->>'especificacao','')), ''),
      nullif(v_pend->>'quantidade','')::numeric,
      nullif(trim(coalesce(v_pend->>'unidade','')), ''),
      trim(p->>'solicitante_nome'),
      trim(p->>'setor')
    );
  end loop;

  insert into historico (soc_id, status_anterior, status_novo, usuario, comentario)
  values (v_id, null, 'Solicitada', trim(p->>'solicitante_nome'), 'SOC aberta pelo formulario publico');

  return jsonb_build_object('id', v_id, 'numero', v_numero);
end;
$$;

revoke all on function abrir_soc(jsonb) from public;
grant execute on function abrir_soc(jsonb) to anon, authenticated;

-- ---------- 4. CATALOGO INICIAL (troque pelos itens reais) ----------

insert into itens_catalogo (codigo, descricao, categoria, especificacao, unidade, fornecedor_usual)
select * from (values
  ('PAR-001','Parafuso sextavado M8 x 40 mm','Parafuso/Fixacao','Aco carbono classe 8.8, rosca M8 x 1,25, comprimento 40 mm, cabeca sextavada, zincado branco','UN',null),
  ('PAR-002','Parafuso sextavado M10 x 50 mm','Parafuso/Fixacao','Aco carbono classe 8.8, rosca M10 x 1,50, comprimento 50 mm, cabeca sextavada, zincado branco','UN',null),
  ('PAR-003','Porca sextavada M8','Parafuso/Fixacao','Aco carbono classe 8, rosca M8 x 1,25, zincada branca','UN',null),
  ('PAR-004','Arruela lisa M8','Parafuso/Fixacao','Aco carbono, diametro interno 8,4 mm, externo 16 mm, espessura 1,6 mm, zincada','UN',null),
  ('BRO-001','Broca HSS 6 mm','Broca/Ferramenta de corte','Aco rapido HSS-G, diametro 6 mm, haste cilindrica, DIN 338, ponta 118 graus','UN',null),
  ('BRO-002','Broca HSS 8 mm','Broca/Ferramenta de corte','Aco rapido HSS-G, diametro 8 mm, haste cilindrica, DIN 338, ponta 118 graus','UN',null),
  ('BRO-003','Broca HSS 10 mm','Broca/Ferramenta de corte','Aco rapido HSS-G, diametro 10 mm, haste cilindrica, DIN 338, ponta 118 graus','UN',null),
  ('ROL-001','Rolamento rigido 6204 2RS','Rolamento','Rolamento de esferas, furo 20 mm, externo 47 mm, largura 14 mm, vedacao dupla 2RS','UN',null),
  ('ROL-002','Rolamento rigido 6205 2RS','Rolamento','Rolamento de esferas, furo 25 mm, externo 52 mm, largura 15 mm, vedacao dupla 2RS','UN',null),
  ('RET-001','Retentor 25 x 47 x 7 mm','Vedacao/Retentor','Retentor de oleo em NBR, eixo 25 mm, alojamento 47 mm, altura 7 mm','UN',null),
  ('RET-002','Retentor 30 x 52 x 7 mm','Vedacao/Retentor','Retentor de oleo em NBR, eixo 30 mm, alojamento 52 mm, altura 7 mm','UN',null),
  ('COR-001','Correia em V perfil A-38','Transmissao','Correia trapezoidal perfil A, comprimento primitivo 38 polegadas, borracha reforcada','UN',null),
  ('DIS-001','Disco de corte 7 polegadas','Material de consumo','Disco de corte para metal, diametro 180 mm, espessura 1,6 mm, furo 22,23 mm','UN',null),
  ('LUB-001','Graxa industrial lito-calcio EP2','Lubrificante','Graxa lito-calcica com EP, grau NLGI 2, balde 20 kg, uso geral em rolamentos','KG',null),
  ('LUB-002','Oleo hidraulico ISO VG 68','Lubrificante','Oleo hidraulico mineral ISO VG 68, balde 20 litros','L',null),
  ('EPI-001','Luva de protecao mecanica','EPI','Luva em malha de poliester com banho de latex, punho elastico, par','PAR',null)
) as v
where not exists (select 1 from itens_catalogo where codigo = v.column1);

-- ---------- 5. SOCs DE DEMONSTRACAO ----------
-- Apague depois com:  delete from socs where numero like 'SOC-DEMO-%';

insert into socs (numero, solicitante_nome, matricula, setor, turno, equipamento, tag,
                  tipo_demanda, criticidade, justificativa, status, status_desde)
select * from (values
  ('SOC-DEMO-001','Joao Batista','1023','Manutencao','1','Prensa hidraulica 200t','PR-02','Corretiva','Parada de maquina','Vazamento no cilindro principal. Maquina parada.','Solicitada', now() - interval '1 day'),
  ('SOC-DEMO-002','Carlos Eduardo','1088','Manutencao','2','Enchedeira linha 3','EN-03','Corretiva','Alta','Rolamento com ruido e vibracao acima do normal.','Em Analise', now() - interval '3 day'),
  ('SOC-DEMO-003','Marcos Paulo','1102','Utilidades','1','Compressor de ar 30 hp','CP-01','Preventiva','Normal','Troca de retentor conforme plano de manutencao.','Em Cotacao', now() - interval '6 hour'),
  ('SOC-DEMO-004','Ana Paula Souza','1055','Producao','3','Esteira de saida','ES-05','Corretiva','Normal','Correia danificada, risco de parada.','OC Emitida', now() - interval '2 day'),
  ('SOC-DEMO-005','Rafael Lima','1077','Manutencao','1','Torno CNC','TC-01','Melhoria','Baixa','Discos de corte para a bancada de apoio.','Recebido', now() - interval '10 day')
) as v
where not exists (select 1 from socs where numero = v.column1);

insert into soc_itens (soc_id, descricao, especificacao, quantidade, unidade)
select s.id, 'Retentor 30 x 52 x 7 mm', 'Retentor de oleo em NBR, eixo 30 mm, alojamento 52 mm, altura 7 mm', 4, 'UN'
from socs s where s.numero = 'SOC-DEMO-001'
and not exists (select 1 from soc_itens i where i.soc_id = s.id);

insert into soc_itens (soc_id, descricao, especificacao, quantidade, unidade)
select s.id, 'Rolamento rigido 6205 2RS', 'Rolamento de esferas, furo 25 mm, externo 52 mm, largura 15 mm, vedacao dupla 2RS', 2, 'UN'
from socs s where s.numero = 'SOC-DEMO-002'
and not exists (select 1 from soc_itens i where i.soc_id = s.id);

-- ---------- FIM ----------
