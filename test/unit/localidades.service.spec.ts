import { Test } from "@nestjs/testing";
import { AppCacheService } from "../../src/common/cache/cache.service";
import { IbgeClientService } from "../../src/ibge/clients/ibge-client.service";
import { LocalidadesService } from "../../src/ibge/services/localidades.service";

describe("LocalidadesService", () => {
  let service: LocalidadesService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        LocalidadesService,
        {
          provide: IbgeClientService,
          useValue: {
            getEstados: jest.fn().mockResolvedValue([
              {
                id: 35,
                sigla: "SP",
                nome: "Sao Paulo",
                regiao: { id: 3, sigla: "SE", nome: "Sudeste" },
              },
            ]),
            getMunicipios: jest.fn().mockResolvedValue([
              {
                id: 3550308,
                nome: "Sao Paulo",
                estadoId: 35,
                estadoSigla: "SP",
                estadoNome: "Sao Paulo",
                regiao: { id: 3, sigla: "SE", nome: "Sudeste" },
              },
            ]),
            getMunicipiosByUf: jest.fn().mockResolvedValue([
              {
                id: 3550308,
                nome: "Sao Paulo",
                estadoId: 35,
                estadoSigla: "SP",
                estadoNome: "Sao Paulo",
                regiao: { id: 3, sigla: "SE", nome: "Sudeste" },
              },
            ]),
          },
        },
        {
          provide: AppCacheService,
          useValue: {
            wrap: jest.fn((_: string, __: number, factory: () => unknown) =>
              factory(),
            ),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(LocalidadesService);
  });

  it("converte UF para codigo IBGE via lista de estados", async () => {
    await expect(service.getEstadoByUf("sp")).resolves.toMatchObject({
      id: 35,
      sigla: "SP",
    });
  });

  it("rejeita UF invalida", async () => {
    await expect(service.getEstadoByUf("SPO")).rejects.toMatchObject({
      response: expect.objectContaining({ error: "INVALID_UF" }),
    });
  });

  it("busca municipio pelo nome ignorando acentos e caixa", async () => {
    await expect(
      service.getMunicipioByName("são paulo"),
    ).resolves.toMatchObject({
      id: 3550308,
      nome: "Sao Paulo",
      estadoSigla: "SP",
    });
  });
});
