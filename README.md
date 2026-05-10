# API IBGE Sobrenomes

API backend em Node.js, TypeScript e NestJS para consultar rankings de sobrenomes brasileiros a partir de dados publicos do IBGE, com foco no Censo 2022.

O projeto expoe rankings por Brasil, estado e municipio, alem de consultas por sobrenome em localidades especificas. PostgreSQL pode ser usado como indice persistente para reduzir chamadas ao IBGE, e Redis pode ser usado como cache de respostas.

## Stack

- Node.js 20
- NestJS
- TypeScript
- Prisma
- PostgreSQL
- Redis opcional
- Swagger/OpenAPI
- Jest
- Docker Compose

## Funcionalidades

- Ranking nacional de sobrenomes.
- Ranking por estado.
- Ranking por municipio usando codigo IBGE ou nome do municipio.
- Busca de um sobrenome no Brasil, em um estado ou em um municipio.
- Normalizacao de nomes de municipio sem diferenciar acentos, til, cedilha ou caixa.
- Cache em memoria por padrao, com Redis quando `REDIS_URL` estiver disponivel.
- Jobs de sincronizacao para popular o indice local em PostgreSQL.

## Origem Dos Dados

Localidades:

- `https://servicodados.ibge.gov.br/api/v1/localidades/estados/`
- `https://servicodados.ibge.gov.br/api/v1/localidades/municipios`
- `https://servicodados.ibge.gov.br/api/v1/localidades/estados/{UF}/municipios`

Sobrenomes:

- `https://servicodados.ibge.gov.br/api/v3/nomes/2022/localidade/0/ranking/sobrenome`
- `https://servicodados.ibge.gov.br/api/v3/nomes/2022/localidade/{idLocalidade}/ranking/sobrenome`

Os endpoints `v3` de sobrenomes do Censo 2022 foram isolados em `IbgeClientService`, porque a documentacao oficial do IBGE ainda referencia principalmente a API de nomes v2 e dados do Censo 2010.

## Requisitos

- Node.js 20 ou superior
- npm
- Docker e Docker Compose para rodar com PostgreSQL e Redis

## Configuracao

Copie o arquivo de exemplo:

```bash
cp .env.example .env
```

Variaveis principais:

```env
PORT=3000
DATABASE_URL=postgresql://user:password@postgres:5432/sobrenomes
REDIS_URL=redis://redis:6379
IBGE_API_BASE_URL=https://servicodados.ibge.gov.br/api
IBGE_CENSUS_YEAR=2022
```

Nunca versione `.env`. Use `.env.example` para documentar as variaveis esperadas.

## Rodando Com Docker

```bash
cp .env.example .env
docker compose up --build
```

A API ficara disponivel em:

```bash
http://localhost:3000
```

Swagger/OpenAPI:

```bash
http://localhost:3000/docs
```

Servicos do Compose:

- `api`
- `postgres`
- `redis`

## Rodando Localmente

Para rodar a API fora do Docker, configure `DATABASE_URL` e `REDIS_URL` apontando para servicos acessiveis pela maquina local.

```bash
npm install
cp .env.example .env
npm run prisma:generate
npm run start:dev
```

Build de producao:

```bash
npm run build
npm start
```

## Endpoints

### Localidades

```http
GET /api/v1/localidades/estados
GET /api/v1/localidades/municipios
GET /api/v1/localidades/estados/SP/municipios
```

### Rankings

```http
GET /api/v1/sobrenomes/ranking/brasil?page=1&limit=30
GET /api/v1/sobrenomes/ranking/estados/SP?page=1&limit=30
GET /api/v1/sobrenomes/ranking/municipios/3550308?page=1&limit=30
GET /api/v1/sobrenomes/ranking/municipios/Sao%20Paulo?uf=SP&page=1&limit=30
```

### Consultas Por Sobrenome

```http
GET /api/v1/sobrenomes/Silva
GET /api/v1/sobrenomes/Silva/estados
GET /api/v1/sobrenomes/Silva/estados/SP
GET /api/v1/sobrenomes/Silva/municipios?uf=SP&page=1&limit=30
GET /api/v1/sobrenomes/Silva/municipios/3550308
GET /api/v1/sobrenomes/Silva/municipios/Sao%20Paulo?uf=SP
```

`localidade 0` representa Brasil. Estados usam codigo IBGE da UF, como `35` para Sao Paulo. Municipios usam codigo IBGE municipal, como `3550308` para Sao Paulo/SP.

Os endpoints de municipio aceitam codigo IBGE ou nome. Quando usar nome, informe `uf` para desambiguar municipios homonimos. A comparacao do nome ignora acentos, til, cedilha, espacos duplicados e diferenca entre maiusculas/minusculas.

## Exemplo De Resposta

```json
{
  "data": [
    {
      "sobrenome": "Silva",
      "frequencia": 34030104,
      "percentual": 16.7569,
      "popularidade": {
        "rank": 1
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 30,
    "total": 201601,
    "totalPages": 6721,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

Quando um sobrenome nao aparece na base publica, a API nao interpreta isso como frequencia zero. A resposta usa:

```json
{
  "found": false,
  "reason": "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY",
  "message": "O sobrenome nao foi encontrado na base publica do IBGE ou pode ter sido omitido por regra de sigilo estatistico."
}
```

## Banco De Dados

Schema Prisma:

```bash
prisma/schema.prisma
```

Comandos:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:push
```

No Docker, a API executa `prisma db push` na inicializacao para manter o schema local alinhado durante esta fase inicial.

Tabelas principais:

- `states`
- `municipalities`
- `surname_rankings`
- `sync_statuses`

## Sincronizacao

Os jobs populam o indice local em PostgreSQL. Isso melhora latencia e evita varreduras caras no IBGE durante requests.

Com npm:

```bash
npm run sync:localidades
npm run sync:sobrenomes:brasil
npm run sync:sobrenomes -- estados
npm run sync:sobrenomes -- municipios SP
```

Com Docker:

```bash
docker compose exec api node dist/src/jobs/sync-localidades.job.js
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js brasil
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js estados
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js municipios SP
```

Fluxo recomendado:

```bash
docker compose up -d --build
docker compose exec api node dist/src/jobs/sync-localidades.job.js
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js brasil
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js estados
```

Depois, sincronize municipios por UF conforme demanda:

```bash
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js municipios SP
```

O job de municipios deve ser usado com cuidado. Ele aceita UF, possui delay configuravel por `SYNC_MUNICIPALITIES_DELAY_MS` e suporta retomada por pagina via `SYNC_START_PAGE`.

## Testes

```bash
npm test
npm run test:unit
npm run test:integration
```

Cobertura atual:

- normalizacao de sobrenomes
- normalizacao de municipios
- mapeamento do retorno do IBGE
- paginacao
- conversao de UF para codigo IBGE
- cache
- cliente IBGE com API mockada

## Normalizacao

Sobrenomes:

- remove acentos
- converte para minusculas
- aplica trim
- remove espacos duplicados
- mantem hifen
- nao agrupa grafias diferentes

Municipios:

- remove acentos, til e cedilha
- converte para minusculas
- aplica trim
- remove espacos duplicados

Exemplos:

- `Sao Paulo`, `São Paulo`, `sao paulo` e `SÃO PAULO` encontram o mesmo municipio.
- `Foz do Iguacu` e `Foz do Iguaçu` encontram o mesmo municipio.
- `Souza` e `Sousa` continuam sobrenomes diferentes.
- `Silva` e `Da Silva` continuam sobrenomes diferentes.

## Cache

TTLs sugeridos:

- estados: 7 dias
- municipios: 7 dias
- rankings de sobrenome: 30 dias
- detalhes de busca de sobrenome: 30 dias

## Limites E Cuidados

- A API externa do IBGE deve ser fonte de sincronizacao ou fallback, nao a base de cada consulta em producao.
- Consultas nacionais por municipio dependem de indexacao previa.
- A ausencia de sobrenome pode indicar ausencia na base publica ou omissao por regra de sigilo estatistico.
- O endpoint v3 de sobrenomes do Censo 2022 foi encontrado empiricamente e pode mudar caso o IBGE altere essa superficie.

## O Que Versionar

Inclua no GitHub:

- `src/`
- `test/`
- `prisma/`
- `Dockerfile`
- `docker-compose.yml`
- `.dockerignore`
- `.gitignore`
- `.env.example`
- `package.json`
- `package-lock.json`
- arquivos `tsconfig`, Jest e Nest
- `README.md`

Nao inclua:

- `.env`
- `node_modules/`
- `dist/`
- `coverage/`
- logs e arquivos temporarios

## Licenca

MIT
