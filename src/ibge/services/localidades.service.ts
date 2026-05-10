import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AppCacheService } from "../../common/cache/cache.service";
import { EstadoDto, MunicipioDto } from "../dto/localidades.dto";
import { IbgeClientService } from "../clients/ibge-client.service";

@Injectable()
export class LocalidadesService {
  constructor(
    private readonly ibgeClient: IbgeClientService,
    private readonly cache: AppCacheService,
  ) {}

  async getEstados(): Promise<EstadoDto[]> {
    return this.cache.wrap(
      "localidades:estados",
      ttl("CACHE_TTL_STATES_SECONDS"),
      () => this.ibgeClient.getEstados(),
    );
  }

  async getMunicipios(): Promise<MunicipioDto[]> {
    return this.cache.wrap(
      "localidades:municipios:all",
      ttl("CACHE_TTL_MUNICIPALITIES_SECONDS"),
      () => this.ibgeClient.getMunicipios(),
    );
  }

  async getMunicipiosByUf(uf: string): Promise<MunicipioDto[]> {
    const normalizedUf = this.normalizeUf(uf);
    await this.getEstadoByUf(normalizedUf);

    return this.cache.wrap(
      `localidades:municipios:uf:${normalizedUf}`,
      ttl("CACHE_TTL_MUNICIPALITIES_SECONDS"),
      () => this.ibgeClient.getMunicipiosByUf(normalizedUf),
    );
  }

  async getEstadoByUf(uf: string): Promise<EstadoDto> {
    const normalizedUf = this.normalizeUf(uf);
    const estado = (await this.getEstados()).find(
      (item) => item.sigla === normalizedUf,
    );

    if (!estado) {
      throw new BadRequestException({
        statusCode: 400,
        error: "INVALID_UF",
        message: `UF invalida: ${uf}.`,
      });
    }

    return estado;
  }

  async getMunicipioById(municipioId: number): Promise<MunicipioDto> {
    const municipio = (await this.getMunicipios()).find(
      (item) => item.id === municipioId,
    );

    if (!municipio) {
      throw new NotFoundException({
        statusCode: 404,
        error: "MUNICIPALITY_NOT_FOUND",
        message: `Municipio IBGE ${municipioId} nao encontrado.`,
      });
    }

    return municipio;
  }

  async getMunicipioByName(
    municipioNome: string,
    uf?: string,
  ): Promise<MunicipioDto> {
    const normalizedName = normalizeLocalityName(municipioNome);
    const municipios = uf
      ? await this.getMunicipiosByUf(uf)
      : await this.getMunicipios();

    const matches = municipios.filter(
      (item) => normalizeLocalityName(item.nome) === normalizedName,
    );

    if (matches.length === 1) {
      return matches[0];
    }

    if (matches.length > 1) {
      throw new BadRequestException({
        statusCode: 400,
        error: "AMBIGUOUS_MUNICIPALITY_NAME",
        message:
          "Mais de um municipio foi encontrado com esse nome. Informe a UF para desambiguar.",
        matches: matches.map((item) => ({
          id: item.id,
          nome: item.nome,
          estadoSigla: item.estadoSigla,
          estadoNome: item.estadoNome,
        })),
      });
    }

    throw new NotFoundException({
      statusCode: 404,
      error: "MUNICIPALITY_NOT_FOUND",
      message: `Municipio ${municipioNome} nao encontrado.`,
    });
  }

  normalizeUf(uf: string): string {
    const normalized = uf.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(normalized)) {
      throw new BadRequestException({
        statusCode: 400,
        error: "INVALID_UF",
        message: `UF invalida: ${uf}.`,
      });
    }
    return normalized;
  }
}

function ttl(envName: string): number {
  return Number(process.env[envName] ?? 604800);
}

function normalizeLocalityName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}
