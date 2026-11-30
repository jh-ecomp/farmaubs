import { Module } from "@nestjs/common";
import { InventarioCiclosController } from "./api/controllers/inventario-ciclos.controller";
import { InventarioContagemController } from "./api/controllers/inventario-contagem.controller";
import { CancelarCicloInventarioUseCase } from "./application/use-cases/cancelar-ciclo-inventario.use-case";
import { ConsultarCicloAtivoUseCase } from "./application/use-cases/consultar-ciclo-ativo.use-case";
import { ConsultarMapaDivergenciasUseCase } from "./application/use-cases/consultar-mapa-divergencias.use-case";
import { IniciarCicloInventarioUseCase } from "./application/use-cases/iniciar-ciclo-inventario.use-case";
import { ListarHistoricoCiclosUseCase } from "./application/use-cases/listar-historico-ciclos.use-case";
import { SalvarContagemItemUseCase } from "./application/use-cases/salvar-contagem-item.use-case";
import { SalvarContagensLoteUseCase } from "./application/use-cases/salvar-contagens-lote.use-case";
import {
  REPOSITORIO_INVENTARIO_CICLOS_PORT,
  type RepositorioInventarioCiclosPort,
} from "./domain/ports/inventario-ciclos.repository.port";
import {
  REPOSITORIO_INVENTARIO_ITENS_PORT,
  type RepositorioInventarioItensPort,
} from "./domain/ports/inventario-itens.repository.port";
import { InventarioCiclosPgRepository } from "./infrastructure/adapters/inventario-ciclos-pg.repository";
import { InventarioItensPgRepository } from "./infrastructure/adapters/inventario-itens-pg.repository";

@Module({
  controllers: [InventarioCiclosController, InventarioContagemController],
  providers: [
    InventarioCiclosPgRepository,
    {
      provide: REPOSITORIO_INVENTARIO_CICLOS_PORT,
      useExisting: InventarioCiclosPgRepository,
    },
    {
      provide: IniciarCicloInventarioUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new IniciarCicloInventarioUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: ConsultarCicloAtivoUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new ConsultarCicloAtivoUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: ListarHistoricoCiclosUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new ListarHistoricoCiclosUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    {
      provide: CancelarCicloInventarioUseCase,
      useFactory: (repo: RepositorioInventarioCiclosPort) =>
        new CancelarCicloInventarioUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_CICLOS_PORT],
    },
    InventarioItensPgRepository,
    {
      provide: REPOSITORIO_INVENTARIO_ITENS_PORT,
      useExisting: InventarioItensPgRepository,
    },
    {
      provide: SalvarContagemItemUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new SalvarContagemItemUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
    {
      provide: SalvarContagensLoteUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new SalvarContagensLoteUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
    {
      provide: ConsultarMapaDivergenciasUseCase,
      useFactory: (repo: RepositorioInventarioItensPort) =>
        new ConsultarMapaDivergenciasUseCase(repo),
      inject: [REPOSITORIO_INVENTARIO_ITENS_PORT],
    },
  ],
})
export class InventarioModule {}
