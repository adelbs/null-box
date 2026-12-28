import { Link } from 'react-router-dom'
import { PageHeader } from '@/platform/layout/PageHeader'
import { MessageList } from './MessageList'
import { Empty } from './parts'

export default function InboxView() {
  return (
    <>
      <PageHeader title="Entrada" />
      <MessageList query="" showService empty={<Empty title="Nenhuma mensagem">As mensagens dos <Link to="/aliases" className="text-primary underline underline-offset-4">aliases cadastrados</Link> aparecem aqui.</Empty>} />
    </>
  )
}
