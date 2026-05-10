import { ConfigService } from '@nestjs/config';
import nock from 'nock';
import { IbgeClientService } from '../../src/ibge/clients/ibge-client.service';

describe('IbgeClientService integration', () => {
  const baseUrl = 'https://ibge.test/api';

  afterEach(() => nock.cleanAll());

  it('consulta ranking nacional mockando a API do IBGE', async () => {
    nock(baseUrl)
      .get('/v3/nomes/2022/localidade/0/ranking/sobrenome')
      .query({ page: 1, limit: 30 })
      .reply(200, {
        count: 1,
        page: 1,
        totalPages: 1,
        nextPage: 0,
        previousPage: 0,
        showingFrom: 1,
        showingTo: 1,
        items: [
          {
            nome: 'silva',
            percent: 16.7569,
            frequencia: 34030104,
            rank: 1,
          },
        ],
      });

    const service = new IbgeClientService(
      new ConfigService({
        IBGE_API_BASE_URL: baseUrl,
        IBGE_NOMES_VERSION: 'v3',
        IBGE_LOCALIDADES_VERSION: 'v1',
        IBGE_CENSUS_YEAR: '2022',
      }),
    );

    await expect(service.getSurnameRankingByLocality(0, 1, 30)).resolves.toEqual({
      data: [
        {
          sobrenome: 'Silva',
          frequencia: 34030104,
          percentual: 16.7569,
          popularidade: { rank: 1 },
        },
      ],
      pagination: {
        page: 1,
        limit: 30,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
  });
});
