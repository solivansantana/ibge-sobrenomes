# API IBGE Sobrenomes

API backend em Node.js, TypeScript e NestJS para consultar rankings de sobrenomes brasileiros a partir de dados públicos do IBGE, com foco no Censo 2022.

O projeto expõe rankings por Brasil, estado e município, além de consultas por sobrenome em localidades específicas. PostgreSQL pode ser usado como índice persistente para reduzir chamadas ao IBGE, e Redis pode ser usado como cache de respostas.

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
- Ranking por município usando código IBGE ou nome do município.
- Busca de um sobrenome no Brasil, em um estado ou em um município.
- Normalização de nomes de município sem diferenciar acentos, til, cedilha ou caixa.
- Cache em memória por padrão, com Redis quando `REDIS_URL` estiver disponível.
- Jobs de sincronização para popular o índice local em PostgreSQL.

## Origem dos Dados

Localidades:

- `https://servicodados.ibge.gov.br/api/v1/localidades/estados/`
- `https://servicodados.ibge.gov.br/api/v1/localidades/municipios`
- `https://servicodados.ibge.gov.br/api/v1/localidades/estados/{UF}/municipios`

Sobrenomes:

- `https://servicodados.ibge.gov.br/api/v3/nomes/2022/localidade/0/ranking/sobrenome`
- `https://servicodados.ibge.gov.br/api/v3/nomes/2022/localidade/{idLocalidade}/ranking/sobrenome`

Os endpoints `v3` de sobrenomes do Censo 2022 foram isolados em `IbgeClientService`, porque a documentação oficial do IBGE ainda referencia principalmente a API de nomes v2 e dados do Censo 2010.

## Requisitos

- Node.js 20 ou superior
- npm
- Docker e Docker Compose para rodar com PostgreSQL e Redis

## Configuração

Copie o arquivo de exemplo:

```bash
cp .env.example .env
```

Variáveis principais:

```env
PORT=3000
DATABASE_URL=postgresql://user:password@postgres:5432/sobrenomes
REDIS_URL=redis://redis:6379
IBGE_API_BASE_URL=https://servicodados.ibge.gov.br/api
IBGE_CENSUS_YEAR=2022
```

Nunca versione `.env`. Use `.env.example` para documentar as variáveis esperadas.

## Rodando com Docker

```bash
cp .env.example .env
docker compose up --build
```

A API ficará disponível em:

```bash
http://localhost:3000
```

Swagger/OpenAPI:

```bash
http://localhost:3000/docs
```

Serviços do Compose:

- `api`
- `postgres`
- `redis`

## Rodando localmente

Para rodar a API fora do Docker, configure `DATABASE_URL` e `REDIS_URL` apontando para serviços acessíveis pela máquina local.

```bash
npm install
cp .env.example .env
npm run prisma:generate
npm run start:dev
```

Build de produção:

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

### Consultas por Sobrenome

```http
GET /api/v1/sobrenomes/Silva
GET /api/v1/sobrenomes/Silva/estados
GET /api/v1/sobrenomes/Silva/estados/SP
GET /api/v1/sobrenomes/Silva/municipios?uf=SP&page=1&limit=30
GET /api/v1/sobrenomes/Silva/municipios/3550308
GET /api/v1/sobrenomes/Silva/municipios/Sao%20Paulo?uf=SP
```

`localidade 0` representa Brasil. Estados usam código IBGE da UF, como `35` para São Paulo. Municípios usam código IBGE municipal, como `3550308` para São Paulo/SP.

Os endpoints de município aceitam código IBGE ou nome. Quando usar nome, informe `uf` para desambiguar municípios homônimos. A comparação do nome ignora acentos, til, cedilha, espaços duplicados e diferença entre maiúsculas/minúsculas.

## Exemplo de Resposta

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

Quando um sobrenome não aparece na base pública, a API não interpreta isso como frequência zero. A resposta usa:

```json
{
  "found": false,
  "reason": "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY",
  "message": "O sobrenome não foi encontrado na base pública do IBGE ou pode ter sido omitido por regra de sigilo estatístico."
}
```

## Banco de Dados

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

No Docker, a API executa `prisma db push` na inicialização para manter o schema local alinhado durante esta fase inicial.

Tabelas principais:

- `states`
- `municipalities`
- `surname_rankings`
- `sync_statuses`

## Sincronização

Os jobs populam o índice local em PostgreSQL. Isso melhora latência e evita varreduras caras no IBGE durante requests.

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

Depois, sincronize municípios por UF conforme demanda:

```bash
docker compose exec api node dist/src/jobs/sync-sobrenomes.job.js municipios SP
```

O job de municípios deve ser usado com cuidado. Ele aceita UF, possui delay configurável por `SYNC_MUNICIPALITIES_DELAY_MS` e suporta retomada por página via `SYNC_START_PAGE`.

## Testes

```bash
npm test
npm run test:unit
npm run test:integration
```

Cobertura atual:

- normalização de sobrenomes
- normalização de municípios
- mapeamento do retorno do IBGE
- paginação
- conversão de UF para código IBGE
- cache
- cliente IBGE com API mockada

## Normalização

Sobrenomes:

- remove acentos
- converte para minúsculas
- aplica trim
- remove espaços duplicados
- mantém hífen
- não agrupa grafias diferentes

Municípios:

- remove acentos, til e cedilha
- converte para minúsculas
- aplica trim
- remove espaços duplicados

Exemplos:

- `Sao Paulo`, `São Paulo`, `sao paulo` e `SÃO PAULO` encontram o mesmo município.
- `Foz do Iguacu` e `Foz do Iguaçu` encontram o mesmo município.
- `Souza` e `Sousa` continuam sobrenomes diferentes.
- `Silva` e `Da Silva` continuam sobrenomes diferentes.

## Cache

TTLs sugeridos:

- estados: 7 dias
- municípios: 7 dias
- rankings de sobrenome: 30 dias
- detalhes de busca de sobrenome: 30 dias

## Limites e Cuidados

- A API externa do IBGE deve ser fonte de sincronização ou fallback, não a base de cada consulta em produção.
- Consultas nacionais por município dependem de indexação prévia.
- A ausência de sobrenome pode indicar ausência na base pública ou omissão por regra de sigilo estatístico.
- O endpoint v3 de sobrenomes do Censo 2022 foi encontrado empiricamente e pode mudar caso o IBGE altere essa superfície.

## O que Versionar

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

Não inclua:

- `.env`
- `node_modules/`
- `dist/`
- `coverage/`
- logs e arquivos temporários

## Licença

MIT
