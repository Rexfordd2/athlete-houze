import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import {
  buildOwnedPairingPayload,
  completePreviewOwnedPairing,
  loadPreviewPairingConfig,
  validateConnectCode,
} from '../../_lib/athleteHouzePairing.js'
import { loadAthleteHouzeEnrolledReporterConfig } from '../../_lib/athleteHouzeReporter.js'
import {
  bearerToken,
  createUserClient,
  enrolledDeliveryBlocked,
  houzeCompleteLinkUrl,
  isNilCanaryUser,
  signedHouzeHeaders,
  supabaseAnonCredentials,
} from '../../_lib/athleteHouzeEnrollment.js'

/**
 * Unified Athlete Houze pairing endpoint.
 *
 * Preview path (PR #11): non-production assertion, origin allowlist, owned
 * GoTrue subject, HMAC complete-link to an isolated Houze destination.
 * Enrolled path (ledger-patch): durable athlete_houze_enrollments write after
 * the same owned redemption. Never activates premiumAccessActive.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (enrolledDeliveryBlocked()) {
    return res.status(403).json({ error: 'beta_project_blocked' })
  }

  const previewConfig = loadPreviewPairingConfig()
  const enrolledConfig = loadAthleteHouzeEnrolledReporterConfig()
  if (!previewConfig && !enrolledConfig) {
    return res.status(503).json({ error: 'Pairing unavailable' })
  }

  if (previewConfig) {
    const origin = Array.isArray(req.headers.origin) ? req.headers.origin[0] : req.headers.origin
    if (!origin || origin !== previewConfig.nilRosterOrigin) {
      return res.status(403).json({ error: 'Origin not allowed' })
    }
  }

  const contentType = req.headers['content-type']
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return res.status(415).json({ error: 'JSON required' })
  }

  const body = req.body
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).sort().join(',') !== 'athleteConsent,connectCode' ||
    body.athleteConsent !== true ||
    !validateConnectCode(body.connectCode)
  ) {
    return res.status(400).json({ error: 'Invalid request' })
  }

  const accessToken = bearerToken(req.headers.authorization)
  if (!accessToken) return res.status(401).json({ error: 'Authentication required' })

  const creds = supabaseAnonCredentials()
  if (!creds) return res.status(503).json({ error: 'Pairing unavailable' })

  const source = createClient(creds.url, creds.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: 'Bearer ' + accessToken } },
  })

  let verifiedUserId: string | undefined
  try {
    const { data, error } = await source.auth.getUser(accessToken)
    if (error || !data.user) return res.status(401).json({ error: 'Authentication required' })
    if (isNilCanaryUser(data.user)) {
      return res.status(403).json({ error: 'canary_must_use_canary_path' })
    }
    verifiedUserId = data.user.id
  } catch {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const payload = buildOwnedPairingPayload(verifiedUserId!, body.connectCode)
  if (!payload) return res.status(403).json({ error: 'Ownership not verified' })

  let houzeAthleteId: string | null = null

  if (previewConfig) {
    const paired = await completePreviewOwnedPairing({ config: previewConfig, payload })
    if (!paired.ok) {
      return res
        .status(paired.code === 'unavailable' ? 503 : 409)
        .json({ error: 'Pairing was not completed' })
    }
    houzeAthleteId = paired.athleteId
  } else if (enrolledConfig) {
    const completeBody = JSON.stringify(payload)
    const completeResponse = await fetch(houzeCompleteLinkUrl(enrolledConfig.endpoint), {
      method: 'POST',
      headers: signedHouzeHeaders(enrolledConfig, completeBody),
      body: completeBody,
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    })
    const completeJson = (await completeResponse.json().catch(() => ({}))) as {
      status?: string
      athleteId?: string
      enrollmentKind?: string
      identityId?: string
      backfillConsented?: boolean
    }
    if (
      !completeResponse.ok ||
      completeJson.status !== 'linked' ||
      completeJson.enrollmentKind !== 'production' ||
      typeof completeJson.athleteId !== 'string' ||
      typeof completeJson.identityId !== 'string' ||
      completeJson.backfillConsented !== false
    ) {
      return res.status(completeResponse.status === 409 ? 409 : 502).json({
        error: 'Pairing was not completed',
      })
    }
    houzeAthleteId = completeJson.athleteId
  }

  // Durable pairing record when enrollment tables are present (enrolled mode or
  // preview stacks that applied 20260910). Missing table must not fake success
  // for enrolled mode; preview acknowledgment can still succeed without it.
  const userClient = createUserClient(accessToken)
  if (userClient && (enrolledConfig || houzeAthleteId || previewConfig)) {
    const athleteIdForRow = houzeAthleteId
    if (athleteIdForRow || enrolledConfig) {
      // For preview-only Houze responses that omit athleteId in the NIL reply,
      // skip durable write unless enrolled mode requires it.
      if (athleteIdForRow) {
        const { error } = await userClient.from('athlete_houze_enrollments').upsert(
          {
            user_id: verifiedUserId,
            houze_athlete_id: athleteIdForRow,
            consent_scope: 'restricted',
            status: 'linked',
            connected_at: new Date().toISOString(),
            disconnected_at: null,
            last_error: null,
          },
          { onConflict: 'user_id' },
        )
        if (error && enrolledConfig) {
          return res.status(500).json({ error: 'enrollment_write_failed' })
        }
      } else if (enrolledConfig) {
        return res.status(502).json({ error: 'Pairing was not completed' })
      }
    }
  }

  return res.status(200).json({
    status: 'linked',
    premiumAccessActive: false,
    enrollmentKind: 'production',
    ...(houzeAthleteId ? { houzeAthleteId } : {}),
  })
}
