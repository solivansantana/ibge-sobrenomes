import { Injectable, Logger } from '@nestjs/common';
import { LocalityType, Prisma, RankingSource } from '@prisma/client';
import { normalizeSurname } from '../../common/utils/normalize-surname';
import { PaginatedResponse } from '../../common/utils/pagination';
import { PrismaService } from '../../database/prisma.service';
import {
  RankingQueryDto,
  SobrenomeMunicipiosQueryDto,
  SobrenomeRankingItemDto,
} from '../dto/sobrenomes.dto';

export interface IndexedMunicipalityPresence extends Record<string, unknown> {
  municipioId: number;
  municipioNome: string;
  estadoSigla?: string;
  sobrenome: string;
  frequencia: number;
  percent: number;
  rank: number;
  encontrado: true;
}

export interface IndexedStatePresence {
  localityIbgeId: number;
  stateSigla?: string | null;
  surnameDisplay: string;
  frequency: number;
  percent: number;
  rank: number;
}

@Injectable()
export class SobrenomesRepository {
  private readonly logger = new Logger(SobrenomesRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  async hasCompletedLocalityIndex(
    localityType: LocalityType,
    localityIbgeId: number,
  ): Promise<boolean> {
    try {
      const status = await this.prisma.syncStatus.findUnique({
        where: {
          localityType_localityIbgeId_source: {
            localityType,
            localityIbgeId,
            source: RankingSource.IBGE_CENSO_2022,
          },
        },
      });
      return status?.status === 'COMPLETED';
    } catch (error: unknown) {
      this.logger.warn(`Indice indisponivel: ${String(error)}`);
      return false;
    }
  }

  async countByLocality(
    localityType: LocalityType,
    localityIbgeId: number,
    search?: string,
  ): Promise<number> {
    try {
      return this.prisma.surnameRanking.count({
        where: this.localityWhere(localityType, localityIbgeId, search),
      });
    } catch (error: unknown) {
      this.logger.warn(`Falha ao contar indice de sobrenomes: ${String(error)}`);
      return 0;
    }
  }

  async getCompletedLocalityIds(
    localityType: LocalityType,
  ): Promise<number[]> {
    try {
      const statuses = await this.prisma.syncStatus.findMany({
        where: {
          localityType,
          source: RankingSource.IBGE_CENSO_2022,
          status: 'COMPLETED',
        },
        select: { localityIbgeId: true },
      });
      return statuses.map((status) => status.localityIbgeId);
    } catch (error: unknown) {
      this.logger.warn(`Falha ao buscar status de indice: ${String(error)}`);
      return [];
    }
  }

  async listStatePresence(
    sobrenome: string,
  ): Promise<IndexedStatePresence[]> {
    try {
      const rows = await this.prisma.surnameRanking.findMany({
        where: {
          surnameNormalized: normalizeSurname(sobrenome),
          localityType: 'ESTADO',
          source: RankingSource.IBGE_CENSO_2022,
        },
        select: {
          localityIbgeId: true,
          stateSigla: true,
          surnameDisplay: true,
          frequency: true,
          percent: true,
          rank: true,
        },
      });
      return rows;
    } catch (error: unknown) {
      this.logger.warn(`Falha ao buscar presenca por estado: ${String(error)}`);
      return [];
    }
  }

  async listByLocality(
    localityType: LocalityType,
    localityIbgeId: number,
    query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    const orderBy = this.rankingOrderBy(query.sort);
    const where = this.localityWhere(
      localityType,
      localityIbgeId,
      query.search,
    );
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.surnameRanking.count({ where }),
      this.prisma.surnameRanking.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      data: rows.map((row) => ({
        sobrenome: row.surnameDisplay,
        frequencia: row.frequency,
        percentual: row.percent,
        popularidade: { rank: row.rank },
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
        hasNextPage: query.page * query.limit < total,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async findInLocality(
    localityType: LocalityType,
    localityIbgeId: number,
    sobrenome: string,
  ): Promise<SobrenomeRankingItemDto | null> {
    try {
      const row = await this.prisma.surnameRanking.findUnique({
        where: {
          surnameNormalized_localityType_localityIbgeId_source: {
            surnameNormalized: normalizeSurname(sobrenome),
            localityType,
            localityIbgeId,
            source: RankingSource.IBGE_CENSO_2022,
          },
        },
      });

      return row
        ? {
            sobrenome: row.surnameDisplay,
            frequencia: row.frequency,
            percentual: row.percent,
            popularidade: { rank: row.rank },
          }
        : null;
    } catch (error: unknown) {
      this.logger.warn(`Falha ao buscar sobrenome indexado: ${String(error)}`);
      return null;
    }
  }

  async listMunicipalityPresence(
    sobrenome: string,
    query: SobrenomeMunicipiosQueryDto,
  ): Promise<PaginatedResponse<IndexedMunicipalityPresence>> {
    const where: Prisma.SurnameRankingWhereInput = {
      surnameNormalized: normalizeSurname(sobrenome),
      localityType: 'MUNICIPIO',
      source: RankingSource.IBGE_CENSO_2022,
      ...(query.uf ? { stateSigla: query.uf.trim().toUpperCase() } : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.surnameRanking.count({ where }),
      this.prisma.surnameRanking.findMany({
        where,
        orderBy: this.municipalityOrderBy(query.orderBy, query.direction),
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      data: rows.map((row) => ({
        municipioId: row.localityIbgeId,
        municipioNome: row.localityName,
        estadoSigla: row.stateSigla ?? undefined,
        sobrenome: row.surnameDisplay,
        frequencia: row.frequency,
        percent: row.percent,
        rank: row.rank,
        encontrado: true,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
        hasNextPage: query.page * query.limit < total,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  private localityWhere(
    localityType: LocalityType,
    localityIbgeId: number,
    search?: string,
  ): Prisma.SurnameRankingWhereInput {
    return {
      localityType,
      localityIbgeId,
      source: RankingSource.IBGE_CENSO_2022,
      ...(search
        ? {
            surnameNormalized: {
              contains: normalizeSurname(search),
              mode: 'insensitive',
            },
          }
        : {}),
    };
  }

  private rankingOrderBy(
    sort?: RankingQueryDto['sort'],
  ): Prisma.SurnameRankingOrderByWithRelationInput {
    if (sort === 'frequencia') {
      return { frequency: 'desc' };
    }
    if (sort === 'percent') {
      return { percent: 'desc' };
    }
    return { rank: 'asc' };
  }

  private municipalityOrderBy(
    orderBy: SobrenomeMunicipiosQueryDto['orderBy'],
    direction: SobrenomeMunicipiosQueryDto['direction'],
  ): Prisma.SurnameRankingOrderByWithRelationInput {
    if (orderBy === 'rank') {
      return { rank: direction };
    }
    if (orderBy === 'percent') {
      return { percent: direction };
    }
    return { frequency: direction };
  }
}
