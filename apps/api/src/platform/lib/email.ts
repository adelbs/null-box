// Código de acesso por e-mail (SES). Em dev, só mostra o código no terminal.
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'
import app from '../../../../../app.config.json' with { type: 'json' }

let client: SESv2Client | undefined

export async function sendOtp(to: string, code: string): Promise<void> {
  if (process.env.LOCAL_DATA_DIR) {
    console.log(`\n[E-MAIL] Para: ${to}\n[E-MAIL] Código: ${code}\n`)
    return
  }
  client ??= new SESv2Client({})
  await client.send(new SendEmailCommand({
    FromEmailAddress: `${app.name} <${process.env.SES_FROM}>`,
    Destination: { ToAddresses: [to] },
    Content: {
      Simple: {
        Subject: { Data: `${code} é seu código de acesso — ${app.name}`, Charset: 'UTF-8' },
        Body: { Text: { Data: `Seu código de acesso: ${code}\n\nEle vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.`, Charset: 'UTF-8' } },
      },
    },
  }))
}
