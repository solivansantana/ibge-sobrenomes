import { PaginatedResponse } from '../../common/utils/pagination';
import { SobrenomeRankingItemDto } from '../dto/sobrenomes.dto';

export interface IbgeSurnameItem {
  nome: string;
  percent: number;
  frequencia: number;
  rank: number;
}

export interface IbgePaginatedRanking {
  count: number;
  page: number;
  totalPages: number;
  nextPage: number;
  previousPage: number;
  items: IbgeSurnameItem[];
}

export function mapIbgeSurnameItem(
  input: IbgeSurnameItem,
): SobrenomeRankingItemDto {
  return {
    sobrenome: toDisplaySurname(input.nome),
    frequencia: Number(input.frequencia),
    percentual: Number(input.percent),
    popularidade: {
      rank: Number(input.rank),
    },
  };
}

export function mapIbgeRankingPage(
  input: IbgePaginatedRanking,
  limit: number,
): PaginatedResponse<SobrenomeRankingItemDto> {
  return {
    data: input.items.map(mapIbgeSurnameItem),
    pagination: {
      page: Number(input.page),
      limit,
      total: Number(input.count),
      totalPages: Number(input.totalPages),
      hasNextPage: Number(input.nextPage) > 0,
      hasPreviousPage: Number(input.previousPage) > 0,
    },
  };
}

function toDisplaySurname(value: string): string {
  return value
    .split(' ')
    .map((part) =>
      part ? `${part[0].toUpperCase()}${part.slice(1).toLowerCase()}` : part,
    )
    .join(' ');
}
