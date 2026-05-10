import { EstadoDto, MunicipioDto } from '../dto/localidades.dto';

interface IbgeRegiao {
  id: number;
  sigla: string;
  nome: string;
}

interface IbgeUf {
  id: number;
  sigla: string;
  nome: string;
  regiao: IbgeRegiao;
}

interface IbgeMunicipio {
  id: number;
  nome: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: IbgeUf;
    };
  };
  'regiao-imediata'?: {
    'regiao-intermediaria'?: {
      UF?: IbgeUf;
    };
  };
}

export function mapIbgeEstado(input: IbgeUf): EstadoDto {
  return {
    id: input.id,
    sigla: input.sigla,
    nome: input.nome,
    regiao: {
      id: input.regiao.id,
      sigla: input.regiao.sigla,
      nome: input.regiao.nome,
    },
  };
}

export function mapIbgeMunicipio(input: IbgeMunicipio): MunicipioDto {
  const uf =
    input['regiao-imediata']?.['regiao-intermediaria']?.UF ??
    input.microrregiao?.mesorregiao?.UF;

  if (!uf) {
    throw new Error('Resposta inesperada do IBGE: municipio sem UF.');
  }

  return {
    id: input.id,
    nome: input.nome,
    estadoId: uf.id,
    estadoSigla: uf.sigla,
    estadoNome: uf.nome,
    regiao: {
      id: uf.regiao.id,
      sigla: uf.regiao.sigla,
      nome: uf.regiao.nome,
    },
  };
}
