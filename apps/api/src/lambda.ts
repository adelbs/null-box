import { createLambda } from './platform/lambda.ts'
import { dispatch } from './router.ts'

export const handler = createLambda(dispatch)
