import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { loadAthleteHouzeEnrolledReporterConfig } from '../../_lib/athleteHouzeReporter'
import {
	HOUZE_PAIRING_CODE,
	bearerToken,
	createUserClient,
	enrolledDeliveryBlocked,
	houzeCompleteLinkUrl,
	isNilCanaryUser,
	signedHouzeHeaders,
	supabaseAnonCredentials,
} from '../../_lib/athleteHouzeEnrollment'

export default async function handler(req: VercelRequest, res: VercelResponse) {
	res.setHeader('Cache-Control', 'no-store')
	if (req.method !== 'POST') {
		res.setHeader('Allow', 'POST')
		return res.status(405).json({ error: 'method_not_allowed' })
	}

	if (enrolledDeliveryBlocked()) {
		return res.status(403).json({ error: 'beta_project_blocked' })
	}

	const config = loadAthleteHouzeEnrolledReporterConfig()
	if (!config) return res.status(204).end()

	const accessToken = bearerToken(req.headers.authorization)
	if (!accessToken) return res.status(401).json({ error: 'Unauthorized' })

	const creds = supabaseAnonCredentials()
	if (!creds) return res.status(503).json({ error: 'Integration unavailable' })

	const supabase = createClient(creds.url, creds.key, {
		auth: { persistSession: false, autoRefreshToken: false },
		global: { headers: { Authorization: `Bearer ${accessToken}` } },
	})
	const { data: authData, error: authError } = await supabase.auth.getUser(accessToken)
	if (authError || !authData.user) return res.status(401).json({ error: 'Unauthorized' })

	if (isNilCanaryUser(authData.user)) {
		return res.status(403).json({ error: 'canary_must_use_canary_path' })
	}

	const pairingCode =
		typeof req.body?.pairingCode === 'string'
			? req.body.pairingCode.trim().toUpperCase()
			: typeof req.body?.connectCode === 'string'
				? req.body.connectCode.trim().toUpperCase()
				: ''
	if (!HOUZE_PAIRING_CODE.test(pairingCode)) {
		return res.status(400).json({ error: 'invalid_pairing_code' })
	}

	const completeBody = JSON.stringify({
		connectCode: pairingCode,
		externalAthleteId: authData.user.id,
		athleteConsent: true,
		backfillConsented: false,
	})
	const completeResponse = await fetch(houzeCompleteLinkUrl(config.endpoint), {
		method: 'POST',
		headers: signedHouzeHeaders(config, completeBody),
		body: completeBody,
	})
	const completeJson = (await completeResponse.json().catch(() => ({}))) as {
		status?: string
		athleteId?: string
		error?: string
		code?: string
	}
	if (
		!completeResponse.ok ||
		completeJson.status !== 'linked' ||
		typeof completeJson.athleteId !== 'string'
	) {
		return res.status(completeResponse.status === 409 ? 409 : 502).json({
			error: completeJson.error ?? completeJson.code ?? 'houze_complete_link_failed',
		})
	}

	const userClient = createUserClient(accessToken)
	if (!userClient) return res.status(503).json({ error: 'Integration unavailable' })
	const { error } = await userClient.from('athlete_houze_enrollments').upsert(
		{
			user_id: authData.user.id,
			houze_athlete_id: completeJson.athleteId,
			consent_scope: 'restricted',
			status: 'linked',
			connected_at: new Date().toISOString(),
			disconnected_at: null,
			last_error: null,
		},
		{ onConflict: 'user_id' }
	)
	if (error) return res.status(500).json({ error: 'enrollment_write_failed' })

	return res.status(200).json({
		ok: true,
		houzeAthleteId: completeJson.athleteId,
		enrollmentKind: 'production',
	})
}
