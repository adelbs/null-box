import { createLambda } from './platform/lambda.ts'
import { dispatch } from './router.ts'

export const handler = createLambda(dispatch)
/** E-mails recebidos: outra função, com o mesmo pacote (ver infra/template.yaml) */
export { inbound } from './mailbox/inbound.ts'
