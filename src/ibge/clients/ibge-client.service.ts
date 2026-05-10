import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError, AxiosInstance } from 'axios';
import {
  mapIbgeEstado,
  mapIbgeMunicipio,
} from '../mappers/ibge-localidades.mapper';
import {
  IbgePaginatedRanking,
  mapIbgeRankingPage,
} from '../mappers/ibge-sobrenomes.mapper';
import { EstadoDto, MunicipioDto } from '../dto/localidades.dto';
import { PaginatedResponse } from '../../common/utils/pagination';
import { SobrenomeRankingItemDto } from '../dto/sobrenomes.dto';

@Injectable()
export class IbgeClientService {
  private readonly logger = new Logger(IbgeClientService.name);
  private readonly http: AxiosInstance;
  private readonly localidadesVersion: string;
  private readonly nomesVersion: string;
  private readonly censusYear: string;
  private readonly retryAttempts: number;

  constructor(private readonly config: ConfigService) {
    this.localidadesVersion =
      this.config.get<string>('IBGE_LOCALIDADES_VERSION') ?? 'v1';
    this.nomesVersion = this.config.get<string>('IBGE_NOMES_VERSION') ?? 'v3';
    this.censusYear = this.config.get<string>('IBGE_CENSUS_YEAR') ?? '2022';
    this.retryAttempts = Number(
      this.config.get<string>('IBGE_RETRY_ATTEMPTS') ?? 2,
    );

    this.http = axios.create({
      baseURL:
        this.config.get<string>('IBGE_API_BASE_URL') ??
        'https://servicodados.ibge.gov.br/api',
      timeout: Number(this.config.get<string>('IBGE_TIMEOUT_MS') ?? 8000),
      headers: {
        'User-Agent':
          this.config.get<string>('IBGE_USER_AGENT') ??
          'api-ibge-sobrenomes/0.1',
      },
    });
  }

  async getEstados(): Promise<EstadoDto[]> {
    const data = await this.getWithRetry<unknown[]>(
      `/${this.localidadesVersion}/localidades/estados/`,
    );
    return data.map((item) => mapIbgeEstado(item as Parameters<typeof mapIbgeEstado>[0]));
  }

  async getMunicipios(): Promise<MunicipioDto[]> {
    const data = await this.getWithRetry<unknown[]>(
      `/${this.localidadesVersion}/localidades/municipios`,
    );
    return data.map((item) =>
      mapIbgeMunicipio(item as Parameters<typeof mapIbgeMunicipio>[0]),
    );
  }

  async getMunicipiosByUf(uf: string): Promise<MunicipioDto[]> {
    const data = await this.getWithRetry<unknown[]>(
      `/${this.localidadesVersion}/localidades/estados/${uf}/municipios`,
    );
    return data.map((item) =>
      mapIbgeMunicipio(item as Parameters<typeof mapIbgeMunicipio>[0]),
    );
  }

  async getSurnameRankingByLocality(
    localityId: number,
    page = 1,
    limit = 30,
  ): Promise<PaginatedResponse<SobrenomeRankingItemDto>> {
    const data = await this.getWithRetry<IbgePaginatedRanking>(
      `/${this.nomesVersion}/nomes/${this.censusYear}/localidade/${localityId}/ranking/sobrenome`,
      { page, limit },
    );
    this.assertRankingResponse(data);
    return mapIbgeRankingPage(data, limit);
  }

  private async getWithRetry<T>(
    path: string,
    params?: Record<string, unknown>,
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.retryAttempts; attempt += 1) {
      try {
        this.logger.debug(`GET IBGE ${path} tentativa=${attempt + 1}`);
        const response = await this.http.get<T>(path, { params });
        return response.data;
      } catch (error: unknown) {
        lastError = error;
        if (!this.isRetryable(error) || attempt === this.retryAttempts) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }

    this.throwIbgeError(lastError);
  }

  private isRetryable(error: unknown): boolean {
    if (!axios.isAxiosError(error)) {
      return false;
    }
    return (
      error.code === 'ECONNABORTED' ||
      !error.response ||
      [408, 429, 500, 502, 503, 504].includes(error.response.status)
    );
  }

  private throwIbgeError(error: unknown): never {
    if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
      throw new GatewayTimeoutException({
        statusCode: 504,
        error: 'IBGE_TIMEOUT',
        message: 'Tempo limite excedido ao consultar a API do IBGE.',
      });
    }

    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    throw new BadGatewayException({
      statusCode: 502,
      error: status && status >= 500 ? 'IBGE_TEMPORARY_ERROR' : 'IBGE_ERROR',
      message: 'Nao foi possivel consultar a API do IBGE neste momento.',
    });
  }

  private assertRankingResponse(data: IbgePaginatedRanking): void {
    if (
      typeof data !== 'object' ||
      data === null ||
      !Array.isArray(data.items) ||
      typeof data.count !== 'number'
    ) {
      throw new BadGatewayException({
        statusCode: 502,
        error: 'IBGE_UNEXPECTED_RESPONSE',
        message: 'A API do IBGE retornou uma estrutura inesperada.',
      });
    }
  }
}
