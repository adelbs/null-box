// Tabela única de rotas, usada pelo dev-server.ts e pelo lambda.ts. Rota nova também entra em docs/api.md
// (conferido por tests/platform/contract.test.ts). As rotas do projeto ficam fora de platform/.
import { createDispatch, type Route } from './platform/dispatch.ts'
import { platformRoutes } from './platform/routes.ts'

export const routes: Route[] = [...platformRoutes]

export const dispatch = createDispatch(routes)
