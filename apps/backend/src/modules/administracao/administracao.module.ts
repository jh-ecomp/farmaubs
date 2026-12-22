import { Module } from "@nestjs/common";
import { AdministracaoController } from "./api/controllers/administracao.controller";
import { ListMunicipiosUseCase } from "./application/use-cases/list-municipios.use-case";
import { ListUnidadesSaudeUseCase } from "./application/use-cases/list-unidades-saude.use-case";
import { CreateMunicipioUseCase } from "./application/use-cases/create-municipio.use-case";
import { UpdateMunicipioUseCase } from "./application/use-cases/update-municipio.use-case";
import { ToggleMunicipioStatusUseCase } from "./application/use-cases/toggle-municipio-status.use-case";
import { CreateUnidadeSaudeUseCase } from "./application/use-cases/create-unidade-saude.use-case";
import { UpdateUnidadeSaudeUseCase } from "./application/use-cases/update-unidade-saude.use-case";
import { ToggleUnidadeSaudeStatusUseCase } from "./application/use-cases/toggle-unidade-saude-status.use-case";
import { TypeOrmMunicipioRepository } from "./infrastructure/adapters/typeorm-municipio.repository";
import { TypeOrmHealthUnitRepository } from "../acesso/infrastructure/adapters/typeorm-health-unit.repository";
import {
  REPOSITORIO_MUNICIPIO_PORT,
  type RepositorioMunicipioPort,
} from "./domain/ports/municipio.repository.port";
import {
  REPOSITORIO_UNIDADE_SAUDE_PORT,
  type RepositorioUnidadeSaudePort,
} from "./domain/ports/unidade-saude.repository.port";

@Module({
  controllers: [AdministracaoController],
  providers: [
    ListMunicipiosUseCase,
    ListUnidadesSaudeUseCase,
    TypeOrmMunicipioRepository,
    TypeOrmHealthUnitRepository,
    {
      provide: REPOSITORIO_MUNICIPIO_PORT,
      useExisting: TypeOrmMunicipioRepository,
    },
    {
      provide: REPOSITORIO_UNIDADE_SAUDE_PORT,
      useExisting: TypeOrmHealthUnitRepository,
    },
    {
      provide: CreateMunicipioUseCase,
      useFactory: (municipioRepo: RepositorioMunicipioPort) =>
        new CreateMunicipioUseCase(municipioRepo),
      inject: [REPOSITORIO_MUNICIPIO_PORT],
    },
    {
      provide: UpdateMunicipioUseCase,
      useFactory: (municipioRepo: RepositorioMunicipioPort) =>
        new UpdateMunicipioUseCase(municipioRepo),
      inject: [REPOSITORIO_MUNICIPIO_PORT],
    },
    {
      provide: ToggleMunicipioStatusUseCase,
      useFactory: (municipioRepo: RepositorioMunicipioPort) =>
        new ToggleMunicipioStatusUseCase(municipioRepo),
      inject: [REPOSITORIO_MUNICIPIO_PORT],
    },
    {
      provide: CreateUnidadeSaudeUseCase,
      useFactory: (
        unidadeSaudeRepo: RepositorioUnidadeSaudePort,
        municipioRepo: RepositorioMunicipioPort,
      ) => new CreateUnidadeSaudeUseCase(unidadeSaudeRepo, municipioRepo),
      inject: [REPOSITORIO_UNIDADE_SAUDE_PORT, REPOSITORIO_MUNICIPIO_PORT],
    },
    {
      provide: UpdateUnidadeSaudeUseCase,
      useFactory: (
        unidadeSaudeRepo: RepositorioUnidadeSaudePort,
        municipioRepo: RepositorioMunicipioPort,
      ) => new UpdateUnidadeSaudeUseCase(unidadeSaudeRepo, municipioRepo),
      inject: [REPOSITORIO_UNIDADE_SAUDE_PORT, REPOSITORIO_MUNICIPIO_PORT],
    },
    {
      provide: ToggleUnidadeSaudeStatusUseCase,
      useFactory: (
        unidadeSaudeRepo: RepositorioUnidadeSaudePort,
        municipioRepo: RepositorioMunicipioPort,
      ) => new ToggleUnidadeSaudeStatusUseCase(unidadeSaudeRepo, municipioRepo),
      inject: [REPOSITORIO_UNIDADE_SAUDE_PORT, REPOSITORIO_MUNICIPIO_PORT],
    },
  ],
  exports: [
    ListMunicipiosUseCase,
    ListUnidadesSaudeUseCase,
    CreateMunicipioUseCase,
    UpdateMunicipioUseCase,
    ToggleMunicipioStatusUseCase,
    CreateUnidadeSaudeUseCase,
    UpdateUnidadeSaudeUseCase,
    ToggleUnidadeSaudeStatusUseCase,
    REPOSITORIO_MUNICIPIO_PORT,
    REPOSITORIO_UNIDADE_SAUDE_PORT,
    TypeOrmMunicipioRepository,
    TypeOrmHealthUnitRepository,
  ],
})
export class AdministracaoModule {}
