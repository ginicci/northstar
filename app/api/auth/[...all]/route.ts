import { toNextJsHandler } from 'better-auth/next-js'
import { getAuth } from '@/lib/auth'
import { creditsEnabled } from '@/lib/credits/config'

function disabled() {
  return Response.json({ error: 'Not found' }, { status: 404 })
}

export async function GET(request: Request) {
  if (!creditsEnabled()) return disabled()
  return toNextJsHandler(getAuth()).GET(request)
}

export async function POST(request: Request) {
  if (!creditsEnabled()) return disabled()
  return toNextJsHandler(getAuth()).POST(request)
}
