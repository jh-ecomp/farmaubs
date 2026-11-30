import { Module } from "@nestjs/common";
import { InventarioCiclosController } from "./api/controllers/inventario-ciclos.controller";
import { CancelarCicloInventarioUseCase } from "./application/use-cases/cancelar-ciclo-inventario.use-case";
import { ConsultarCicloAtivoUseCase } from "./application/use-cases/consultar-ciclo-ativo.use-case";
import { IniciarCicloInventarioUseCase } from "./application/use-cases/iniciar-ciclo-inventario.use-case";
import { ListarHistoricoCiclosUseCase } from "./application/use-cases/listar-historico-ciclos.use-case";
import {
  REPOSITORIO_INVENTARIO_CICLOS_PORT,
  type RepositorioInventarioCiclosPort,
} from "./domain/ports/inventario-ciclos.repository.port";
import { InventarioCiclosPgRepository } from "./infrastructure/adapters/inventario-ciclos-pg.repository";

@Module({
  controllers: [InventarioCiclosController],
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
  ],
})
export class InventarioModule {}
