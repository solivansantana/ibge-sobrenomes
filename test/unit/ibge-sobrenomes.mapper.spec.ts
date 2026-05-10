import {
  mapIbgeRankingPage,
  mapIbgeSurnameItem,
} from '../../src/ibge/mappers/ibge-sobrenomes.mapper';

describe('ibge sobrenomes mapper', () => {
  it('mapeia campos do IBGE para a API propria', () => {
    expect(
      mapIbgeSurnameItem({
        nome: 'silva',
        percent: 16.7569,
        frequencia: 34030104,
        rank: 1,
      }),
    ).toEqual({
      sobrenome: 'Silva',
      frequencia: 34030104,
      percentual: 16.7569,
      popularidade: { rank: 1 },
    });
  });

  it('mapeia paginacao do IBGE', () => {
    const result = mapIbgeRankingPage(
      {
        count: 201601,
        page: 1,
        totalPages: 6721,
        nextPage: 2,
        previousPage: 0,
        items: [],
      },
      30,
    );

    expect(result.pagination).toEqual({
      page: 1,
      limit: 30,
      total: 201601,
      totalPages: 6721,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });
});
