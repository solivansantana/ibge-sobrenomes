import { Injectable, NotFoundException } from "@nestjs/common";
import { LocalityType } from "@prisma/client";
import { AppCacheService } from "../../common/cache/cache.service";
import { normalizeSurname } from "../../common/utils/normalize-surname";
import { PaginatedResponse } from "../../common/utils/pagination";
import { IbgeClientService } from "../clients/ibge-client.service";
import {
  RankingQueryDto,
  SobrenomeMunicipiosQueryDto,
  SobrenomeNaoEncontradoDto,
  SobrenomeRankingItemDto,
} from "../dto/sobrenomes.dto";
import { SobrenomesRepository } from "../repositories/sobrenomes.repository";
import { LocalidadesService } from "./localidades.service";

type PresenceByState = {
  estadoId: number;
  estadoSigla: string;
  estadoNome: string;
  sobrenome: string;
  frequencia?: number;
  percent?: number;
  rank?: number;
  encontrado: boolean;
  indexado: boolean;
  reason?: string;
};

type SurnameInState = {
  found: boolean;
  estadoId: number;
  estadoSigla: string;
  estadoNome: string;
  sobrenome: string;
  dadosEstado?: SobrenomeRankingItemDto;
  frequencia?: number;
  percent?: number;
  rank?: number;
  reason?: string;
};

type SurnameInMunicipality = {
  found: boolean;
  municipioId: number;
  municipioNome: string;
  estadoSigla: string;
  estadoNome: string;
  sobrenome: string;
  dadosMunicipio?: SobrenomeRankingItemDto;
  frequencia?: number;
  percent?: number;
  rank?: number;
  reason?: string;
};

@Injectable()
export class SobrenomesService {
  constructor(
    private readonly ibgeClient: IbgeClientService,
    private readonly localidades: LocalidadesService,
    private readonly cache: AppCacheService,
    private readonly repository: SobrenomesRepository,
  ) {}

  async getRankingBrasil(
    query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    return this.getRankingByLocality("BRASIL", 0, query);
  }

  async getRankingByUf(
    uf: string,
    query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    const estado = await this.localidades.getEstadoByUf(uf);
    return this.getRankingByLocality("ESTADO", estado.id, query);
  }

  async getRankingByMunicipio(
    municipio: string,
    query: RankingQueryDto,
    uf?: string,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    const localidade = await this.resolveMunicipio(municipio, uf);
    return this.getRankingByLocality("MUNICIPIO", localidade.id, query);
  }

  async getSobrenomeBrasil(sobrenome: string): Promise<
    | {
        found: true;
        sobrenome: string;
        dadosNacionais: SobrenomeRankingItemDto;
        frequenciaNacional: number;
        percentualNacional: number;
        rankNacional: number;
      }
    | SobrenomeNaoEncontradoDto
  > {
    const item = await this.findSurnameInLocality("BRASIL", 0, sobrenome);
    if (!item) {
      return notFoundPayload();
    }

    return {
      found: true,
      sobrenome: item.sobrenome,
      dadosNacionais: item,
      frequenciaNacional: item.frequencia,
      percentualNacional: item.percentual,
      rankNacional: item.popularidade.rank,
    };
  }

  async getSobrenomeEstados(sobrenome: string): Promise<PresenceByState[]> {
    const estados = await this.localidades.getEstados();
    const [indexedRows, completedIds] = await Promise.all([
      this.repository.listStatePresence(sobrenome),
      this.repository.getCompletedLocalityIds("ESTADO"),
    ]);
    const completed = new Set(completedIds);
    const byStateId = new Map(
      indexedRows.map((row) => [row.localityIbgeId, row]),
    );

    return estados.map((estado) => {
      const row = byStateId.get(estado.id);
      if (row) {
        return {
          estadoId: estado.id,
          estadoSigla: estado.sigla,
          estadoNome: estado.nome,
          sobrenome: row.surnameDisplay,
          frequencia: row.frequency,
          percent: row.percent,
          rank: row.rank,
          encontrado: true,
          indexado: true,
        };
      }

      const indexado = completed.has(estado.id);
      return {
        estadoId: estado.id,
        estadoSigla: estado.sigla,
        estadoNome: estado.nome,
        sobrenome,
        encontrado: false,
        indexado,
        reason: indexado
          ? "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY"
          : "LOCALITY_NOT_INDEXED",
      };
    });
  }

  async getSobrenomeEstado(
    sobrenome: string,
    uf: string,
  ): Promise<SurnameInState> {
    const estado = await this.localidades.getEstadoByUf(uf);
    const item = await this.findSurnameInLocality(
      "ESTADO",
      estado.id,
      sobrenome,
    );

    if (!item) {
      return {
        found: false,
        estadoId: estado.id,
        estadoSigla: estado.sigla,
        estadoNome: estado.nome,
        sobrenome,
        reason: "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY",
      };
    }

    return {
      found: true,
      estadoId: estado.id,
      estadoSigla: estado.sigla,
      estadoNome: estado.nome,
      sobrenome: item.sobrenome,
      dadosEstado: item,
      frequencia: item.frequencia,
      percent: item.percentual,
      rank: item.popularidade.rank,
    };
  }

  async getSobrenomeMunicipios(
    sobrenome: string,
    query: SobrenomeMunicipiosQueryDto,
  ): Promise<PaginatedResponse<Record<string, unknown>>> {
    if (!query.uf) {
      const indexed = await this.repository.listMunicipalityPresence(
        sobrenome,
        query,
      );
      if (indexed.pagination.total > 0) {
        return indexed;
      }

      throw new NotFoundException({
        statusCode: 404,
        error: "MUNICIPAL_SURNAME_INDEX_REQUIRED",
        message:
          "Consulta nacional por municipio requer dados previamente indexados. Informe uf para limitar a consulta em tempo real ou use o job de sincronizacao.",
      });
    }

    const municipios = await this.localidades.getMunicipiosByUf(query.uf);
    const completedMunicipalityIds = new Set(
      await this.repository.getCompletedLocalityIds("MUNICIPIO"),
    );
    const hasIndexedMunicipalityInUf = municipios.some((municipio) =>
      completedMunicipalityIds.has(municipio.id),
    );

    if (!hasIndexedMunicipalityInUf) {
      throw new NotFoundException({
        statusCode: 404,
        error: "MUNICIPAL_SURNAME_INDEX_REQUIRED",
        message:
          "Consulta por municipio requer dados previamente indexados para a UF informada. Execute o job de sincronizacao de municipios para essa UF.",
      });
    }

    return this.repository.listMunicipalityPresence(sobrenome, query);
  }

  async getSobrenomeMunicipio(
    sobrenome: string,
    municipio: string,
    uf?: string,
  ): Promise<SurnameInMunicipality> {
    const localidade = await this.resolveMunicipio(municipio, uf);
    const item = await this.findSurnameInLocality(
      "MUNICIPIO",
      localidade.id,
      sobrenome,
    );

    if (!item) {
      return {
        found: false,
        municipioId: localidade.id,
        municipioNome: localidade.nome,
        estadoSigla: localidade.estadoSigla,
        estadoNome: localidade.estadoNome,
        sobrenome,
        reason: "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY",
      };
    }

    return {
      found: true,
      municipioId: localidade.id,
      municipioNome: localidade.nome,
      estadoSigla: localidade.estadoSigla,
      estadoNome: localidade.estadoNome,
      sobrenome: item.sobrenome,
      dadosMunicipio: item,
      frequencia: item.frequencia,
      percent: item.percentual,
      rank: item.popularidade.rank,
    };
  }

  private async resolveMunicipio(municipio: string, uf?: string) {
    return /^\d+$/.test(municipio)
      ? this.localidades.getMunicipioById(Number(municipio))
      : this.localidades.getMunicipioByName(municipio, uf);
  }

  private async getRankingByLocality(
    localityType: LocalityType,
    localityId: number,
    query: RankingQueryDto,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    const indexedCount = await this.repository.countByLocality(
      localityType,
      localityId,
      query.search,
    );
    if (indexedCount > 0) {
      return this.repository.listByLocality(localityType, localityId, query);
    }

    const key = `sobrenomes:ranking:${localityId}:${query.page}:${query.limit}`;
    const ranking = await this.cache.wrap(
      key,
      ttl("CACHE_TTL_SURNAMES_SECONDS"),
      () =>
        this.ibgeClient.getSurnameRankingByLocality(
          localityId,
          query.page,
          query.limit,
        ),
    );

    let data = ranking.data;
    if (query.search) {
      const search = normalizeSurname(query.search);
      data = data.filter((item) =>
        normalizeSurname(item.sobrenome).includes(search),
      );
    }

    if (query.sort) {
      data = [...data].sort((a, b) => {
        const left = sortableValue(a, query.sort!);
        const right = sortableValue(b, query.sort!);
        return Number(right) - Number(left);
      });
    }

    return { ...ranking, data };
  }

  private async findSurnameInLocality(
    localityType: LocalityType,
    localityId: number,
    sobrenome: string,
  ): Promise<SobrenomeRankingItemDto | null> {
    const normalized = normalizeSurname(sobrenome);
    const key = `sobrenomes:find:${localityId}:${normalized}`;

    return this.cache.wrap(key, ttl("CACHE_TTL_SURNAMES_SECONDS"), async () => {
      const indexed = await this.repository.findInLocality(
        localityType,
        localityId,
        normalized,
      );
      if (indexed) {
        return indexed;
      }

      const fullyIndexed = await this.repository.hasCompletedLocalityIndex(
        localityType,
        localityId,
      );
      if (fullyIndexed) {
        return null;
      }

      let page = 1;
      const limit = 100;

      while (page <= 10000) {
        const ranking = await this.ibgeClient.getSurnameRankingByLocality(
          localityId,
          page,
          limit,
        );
        const item = ranking.data.find(
          (candidate) => normalizeSurname(candidate.sobrenome) === normalized,
        );

        if (item) {
          return item;
        }
        if (!ranking.pagination.hasNextPage) {
          return null;
        }
        page += 1;
      }

      return null;
    });
  }
}

function ttl(envName: string): number {
  return Number(process.env[envName] ?? 2592000);
}

function notFoundPayload(): SobrenomeNaoEncontradoDto {
  return {
    found: false,
    reason: "NOT_FOUND_OR_SUPPRESSED_BY_STATISTICAL_CONFIDENTIALITY",
    message:
      "O sobrenome nao foi encontrado na base publica do IBGE ou pode ter sido omitido por regra de sigilo estatistico.",
  };
}

function sortableValue(
  item: SobrenomeRankingItemDto,
  field: "rank" | "frequencia" | "percent",
): number {
  if (field === "rank") {
    return item.popularidade.rank;
  }
  if (field === "percent") {
    return item.percentual;
  }
  return item.frequencia;
}
