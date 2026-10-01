/**
 * NIL Roster application receiver for Athlete Houze recruiting changes.
 *
 * Route: POST /api/integrations/athlete-houze/recruiting-events
 * Local server: Vite `local-api-middleware` in vite.config.ts loads this module.
 * Persistence: commit_athlete_houze_recruiting_event in
 * supabase/migrations/20260930_athlete_houze_recruiting_events.sql.
 * Prisma is the SQLite demo store and is not used here.
 * The route stays closed unless development mode and the named loopback
 * database are both set. It does not read production Supabase settings.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import postgres from 'postgres'

export const NIL_RECRUITING_TRANSFER_ROUTE =
	'/api/integrations/athlete-houze/recruiting-events'

export const NIL_CURRENT_STALE_GUARD =
	'athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision'

export const NIL_RECEIVER_HEADER = 'nil-roster-application'

const DEV_DATABASE = 'nil_roster_transfer_dev'
const SCHEMA = '1.0.0'
const EVENT_TYPE = 'recruiting.change.recorded'
const UUID_RE =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TOKEN_RE = /^[A-Za-z0-9:_-]{8,120}$/
const PRIVATE_KEY_RE =
	/email|phone|parent|guardian|address|amount|secret|token|password|ssn|birth/i
const REPLAY_WINDOW_SECONDS = 300

type Env = Record<string, string | undefined>

export type RecruitingAck = {
	acknowledged: true
	duplicate: boolean
	stale: boolean
	nilRecordId: string
	appliedRevision: number
	authorizedSummary: Record<string, unknown>
}

export function recruitingReceiverEnabled(env: {
	mode?: string
	databaseUrl?: string
}): boolean {
	if (env.mode !== 'development') return false
	if (!env.databaseUrl) return false
	try {
		const url = new URL(env.databaseUrl.replace(/^postgres(ql)?:/i, 'http:'))
		const host = url.hostname
		if (host !== '127.0.0.1' && host !== 'localhost') return false
		if (host.includes('pooler') || url.hostname.endsWith('neon.tech')) return false
		const database = decodeURIComponent(url.pathname.replace(/^\//, ''))
		return database === DEV_DATABASE
	} catch {
		return false
	}
}

function headerValue(value: string | string[] | undefined): string | null {
	if (Array.isArray(value)) return value[0] ?? null
	return value ?? null
}

export function readHeader(
	headers: Record<string, string | string[] | undefined>,
	name: string
): string | null {
	return headerValue(headers[name] ?? headers[name.toLowerCase()])
}

function safeEqual(a: string, b: string): boolean {
	const left = Buffer.from(a, 'utf8')
	const right = Buffer.from(b, 'utf8')
	if (left.length !== right.length) {
		timingSafeEqual(left, left)
		return false
	}
	return timingSafeEqual(left, right)
}

export function signRecruitingBody(
	rawBody: string,
	timestampSeconds: number,
	secret: string
): string {
	return createHmac('sha256', secret)
		.update(`${timestampSeconds}.`)
		.update(rawBody)
		.digest('hex')
}

function verifySignature(input: {
	rawBody: string
	signatureHeader: string | null
	timestampHeader: string | null
	secret: string
	nowMs?: number
}): boolean {
	const match = /^sha256=([a-fA-F0-9]{64})$/.exec(input.signatureHeader?.trim() ?? '')
	if (!match?.[1]) return false
	const timestamp = Number(input.timestampHeader?.trim() ?? '')
	if (!Number.isFinite(timestamp) || timestamp <= 0) return false
	const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000)
	if (Math.abs(nowSec - timestamp) > REPLAY_WINDOW_SECONDS) return false
	const expected = signRecruitingBody(input.rawBody, timestamp, input.secret)
	return safeEqual(expected.toLowerCase(), match[1].toLowerCase())
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function privateKeys(value: unknown): string[] {
	if (!value || typeof value !== 'object') return []
	const found: string[] = []
	for (const [key, child] of Object.entries(value)) {
		if (PRIVATE_KEY_RE.test(key)) found.push(key)
		found.push(...privateKeys(child))
	}
	return found
}

function parseEvent(value: unknown): { ok: true; event: Record<string, unknown> } | { ok: false } {
	if (!isRecord(value)) return { ok: false }
	if (privateKeys(value).length > 0) return { ok: false }
	if (value.schemaVersion !== SCHEMA) return { ok: false }
	if (value.eventType !== EVENT_TYPE) return { ok: false }
	if (value.sourceApp !== 'athlete_houze') return { ok: false }
	if (
		value.sourceEnvironment !== 'local' &&
		value.sourceEnvironment !== 'test' &&
		value.sourceEnvironment !== 'development'
	) {
		return { ok: false }
	}
	if (typeof value.eventId !== 'string' || !TOKEN_RE.test(value.eventId)) return { ok: false }
	if (typeof value.idempotencyKey !== 'string' || !TOKEN_RE.test(value.idempotencyKey)) {
		return { ok: false }
	}
	if (typeof value.houzeAthleteId !== 'string' || !UUID_RE.test(value.houzeAthleteId)) {
		return { ok: false }
	}
	if (
		typeof value.externalAthleteId !== 'string' ||
		value.externalAthleteId.length < 1 ||
		value.externalAthleteId.length > 120 ||
		value.externalAthleteId.includes('@')
	) {
		return { ok: false }
	}
	if (typeof value.changeKey !== 'string' || !TOKEN_RE.test(value.changeKey)) return { ok: false }
	if (
		typeof value.sourceRevision !== 'number' ||
		!Number.isInteger(value.sourceRevision) ||
		value.sourceRevision < 1 ||
		value.sourceRevision > 1_000_000_000
	) {
		return { ok: false }
	}
	if (typeof value.occurredAt !== 'string' || Number.isNaN(Date.parse(value.occurredAt))) {
		return { ok: false }
	}
	if (!isRecord(value.recruitingChange)) return { ok: false }
	const change = value.recruitingChange
	if (change.kind !== 'shortlist_decision') return { ok: false }
	if (change.decision !== 'interested' && change.decision !== 'pass' && change.decision !== 'hold') {
		return { ok: false }
	}
	if (typeof change.programKey !== 'string' || !TOKEN_RE.test(change.programKey)) return { ok: false }
	if (
		typeof change.programName !== 'string' ||
		change.programName.trim().length < 2 ||
		change.programName.length > 80
	) {
		return { ok: false }
	}
	return { ok: true, event: value }
}

function isAck(value: unknown): value is RecruitingAck {
	if (!isRecord(value)) return false
	return (
		value.acknowledged === true &&
		typeof value.duplicate === 'boolean' &&
		typeof value.stale === 'boolean' &&
		typeof value.nilRecordId === 'string' &&
		typeof value.appliedRevision === 'number' &&
		isRecord(value.authorizedSummary)
	)
}

let devSql: postgres.Sql | null = null

export function developmentQuery(env: Env = process.env): (event: Record<string, unknown>) => Promise<RecruitingAck> {
	return async event => {
		const databaseUrl = env.NIL_ROSTER_TRANSFER_DEV_URL?.trim()
		if (!databaseUrl || !recruitingReceiverEnabled({
			mode: env.NIL_ROSTER_RECRUITING_RECEIVER_MODE,
			databaseUrl,
		})) {
			throw new Error('receiver database is not the local development database')
		}
		if (!devSql) {
			devSql = postgres(databaseUrl, {
				max: 1,
				prepare: false,
				connect_timeout: 5,
				onnotice: () => {},
			})
		}
		const rows = await devSql<{ ack: RecruitingAck }[]>`
			SELECT commit_athlete_houze_recruiting_event(${devSql.json(event)}) AS ack
		`
		const ack = rows[0]?.ack
		if (!isAck(ack)) throw new Error('commit function returned an invalid acknowledgement')
		return ack
	}
}

export async function handleRecruitingEvents(input: {
	method: string | undefined
	rawBody: string
	signatureHeader: string | null
	timestampHeader: string | null
	dropAck?: boolean
	loopback?: boolean
	env?: Env
	query?: (event: Record<string, unknown>) => Promise<RecruitingAck>
	nowMs?: number
}): Promise<{ status: number; body: unknown; dropped: boolean }> {
	const env = input.env ?? process.env
	const databaseUrl = env.NIL_ROSTER_TRANSFER_DEV_URL
	const secret = env.NIL_ROSTER_RECRUITING_HMAC_SECRET?.trim() ?? ''
	if (
		!recruitingReceiverEnabled({
			mode: env.NIL_ROSTER_RECRUITING_RECEIVER_MODE,
			databaseUrl,
		}) ||
		!secret
	) {
		return {
			status: 503,
			body: { error: 'Recruiting receiver is not enabled' },
			dropped: false,
		}
	}
	if (input.method !== 'POST') {
		return { status: 405, body: { error: 'Method not allowed' }, dropped: false }
	}
	if (Buffer.byteLength(input.rawBody) > 65_536) {
		return { status: 413, body: { error: 'Payload too large' }, dropped: false }
	}
	if (
		!verifySignature({
			rawBody: input.rawBody,
			signatureHeader: input.signatureHeader,
			timestampHeader: input.timestampHeader,
			secret,
			nowMs: input.nowMs,
		})
	) {
		return { status: 401, body: { error: 'Unauthorized' }, dropped: false }
	}
	let parsedJson: unknown
	try {
		parsedJson = JSON.parse(input.rawBody)
	} catch {
		return { status: 400, body: { error: 'Invalid JSON' }, dropped: false }
	}
	const parsed = parseEvent(parsedJson)
	if (!parsed.ok) return { status: 400, body: { error: 'Invalid recruiting event' }, dropped: false }
	try {
		const query = input.query ?? developmentQuery(env)
		const ack = await query(parsed.event)
		const dropped = input.dropAck === true && input.loopback === true
		return { status: 200, body: ack, dropped }
	} catch (error) {
		console.error(
			'recruiting receiver commit failed',
			error instanceof Error ? error.name : 'error'
		)
		return { status: 500, body: { error: 'Receiver error' }, dropped: false }
	}
}

export function loopbackAddress(address: string | undefined): boolean {
	return (
		address === '127.0.0.1' ||
		address === '::1' ||
		address === '::ffff:127.0.0.1'
	)
}
