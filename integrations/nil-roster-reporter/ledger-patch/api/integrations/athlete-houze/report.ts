import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import {
	buildNilRosterOpportunityReport,
	loadAthleteHouzeEnrolledReporterConfig,
	loadAthleteHouzeReporterConfig,
	opportunitySourceRevision,
	sendAthleteHouzeReport,
	sourceEnvironment,
} from '../../_lib/athleteHouzeReporter.js'
import {
	bearerToken,
	canaryExternalAthleteId,
	createUserClient,
	drainDeliveryOutbox,
	enqueueOwnedOpportunityDelivery,
	enrolledDeliveryBlocked,
	isNilCanaryUser,
	loadActiveEnrollment,
	loadOwnedOpportunity,
	supabaseAnonCredentials,
} from '../../_lib/athleteHouzeEnrollment.js'

const CLIENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/

function integrationAllowed(
	user: { app_metadata?: Record<string, unknown> },
	externalAthleteId: string,
	expectedCanaryId: string
): boolean {
	return (
		externalAthleteId === expectedCanaryId &&
		user.app_metadata?.workflow_cloud_persistence_canary === true &&
		user.app_metadata?.synthetic_test_data === true
	)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
	res.setHeader('Cache-Control', 'no-store')
	if (req.method !== 'POST') {
		res.setHeader('Allow', 'POST')
		return res.status(405).json({ error: 'Method not allowed' })
	}

	if (enrolledDeliveryBlocked()) {
		return res.status(204).end()
	}

	const accessToken = bearerToken(req.headers.authorization)
	if (!accessToken) return res.status(401).json({ error: 'Unauthorized' })

	const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId.trim() : ''
	if (!CLIENT_ID_PATTERN.test(clientId)) {
		return res.status(400).json({ error: 'Invalid source record' })
	}

	const creds = supabaseAnonCredentials()
	if (!creds) return res.status(503).json({ error: 'Integration unavailable' })

	const supabase = createClient(creds.url, creds.key, {
		auth: { persistSession: false, autoRefreshToken: false },
		global: { headers: { Authorization: `Bearer ${accessToken}` } },
	})
	const { data: authData, error: authError } = await supabase.auth.getUser(accessToken)
	if (authError || !authData.user) return res.status(401).json({ error: 'Unauthorized' })

	const canaryConfig = loadAthleteHouzeReporterConfig()
	const externalAthleteId = canaryExternalAthleteId(authData.user)
	if (
		canaryConfig &&
		externalAthleteId &&
		integrationAllowed(authData.user, externalAthleteId, canaryConfig.canaryExternalAthleteId)
	) {
		const { data: source, error: sourceError } = await supabase
			.from('opportunities')
			.select('client_id,status,category,updated_at,created_at')
			.eq('user_id', authData.user.id)
			.eq('client_id', clientId)
			.maybeSingle()
		if (sourceError || !source) {
			return res.status(404).json({ error: 'Source record not found' })
		}

		const occurredAt = source.updated_at || source.created_at
		const report = buildNilRosterOpportunityReport({
			externalAthleteId,
			sourceRecordId: source.client_id,
			occurredAt,
			status: source.status,
			category: source.category || 'other',
			sourceRevision: opportunitySourceRevision({
				updatedAt: occurredAt,
				status: source.status,
			}),
			environment: sourceEnvironment(),
			enrollmentKind: 'canary',
		})
		const delivered = await sendAthleteHouzeReport(report, canaryConfig)
		if (!delivered.ok) return res.status(503).json({ error: 'Integration delivery failed' })
		return res.status(202).json({ accepted: true, enrollmentKind: 'canary' })
	}

	const enrolledConfig = loadAthleteHouzeEnrolledReporterConfig()
	if (!enrolledConfig) {
		if (!canaryConfig) return res.status(503).json({ error: 'Integration unavailable' })
		return res.status(403).json({ error: 'Integration disabled' })
	}

	if (isNilCanaryUser(authData.user)) {
		return res.status(403).json({ error: 'canary_must_use_canary_path' })
	}

	const userClient = createUserClient(accessToken)
	if (!userClient) return res.status(503).json({ error: 'Integration unavailable' })

	const enrollment = await loadActiveEnrollment(userClient, authData.user.id)
	if (!enrollment) {
		return res.status(403).json({ error: 'missing_consent' })
	}

	const source = await loadOwnedOpportunity(userClient, authData.user.id, clientId)
	if (!source) return res.status(404).json({ error: 'Source record not found' })

	try {
		const queued = await enqueueOwnedOpportunityDelivery({
			client: userClient,
			userId: authData.user.id,
			row: source,
		})
		const drained = await drainDeliveryOutbox({
			client: userClient,
			userId: authData.user.id,
			config: enrolledConfig,
		})
		return res.status(202).json({
			accepted: true,
			enrollmentKind: 'production',
			eventIdentity: queued.eventIdentity,
			sourceRevision: queued.sourceRevision,
			...drained,
		})
	} catch {
		return res.status(503).json({ error: 'Integration delivery failed' })
	}
}
