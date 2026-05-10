import { paginateArray } from '../../src/common/utils/pagination';

describe('paginateArray', () => {
  it('retorna metadados consistentes', () => {
    const result = paginateArray([1, 2, 3, 4, 5], 2, 2);

    expect(result.data).toEqual([3, 4]);
    expect(result.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });
});
