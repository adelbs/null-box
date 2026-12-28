// Cria um usuário no bucket de dados de produção (não há cadastro público). Não sobrescreve quem já existe.
// Uso: AWS_PROFILE=<administrador> npm run user:add -- email@dominio "Nome"
// O perfil de deploy não serve: ele não tem acesso aos dados. Com o SES em sandbox, verifique antes o e-mail no SES.
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { newUser } from './new-user.mjs'

const BUCKET = process.env.DATA_BUCKET ?? 'nb-data-CONTA-us-east-1-an'
const [email, ...name] = process.argv.slice(2)
try {
  const user = newUser(email, name.join(' '))
  await new S3Client({ region: 'us-east-1' }).send(new PutObjectCommand({
    Bucket: BUCKET, Key: `config/users/${user.email}.json`, Body: JSON.stringify(user, null, 2),
    ContentType: 'application/json', IfNoneMatch: '*',
  }))
  console.log(`Usuário criado: ${user.email}`)
} catch (e) {
  console.error(e.name === 'PreconditionFailed' ? 'Usuário já existe.' : e.message)
  process.exit(1)
}
