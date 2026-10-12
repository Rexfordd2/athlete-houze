import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
	ATHLETE_LEDGER_BETA_PROJECT_ID,
	ATHLETE_LEDGER_PRODUCTION_PROJECT_ID,
	buildNilRosterOpportunityReport,
	isAllowedHouzeEndpoint,
	isAthleteLedgerBetaProject,
	loadAthleteHouzeEnrolledReporterConfig,
	loadAthleteHouzeReporterConfig,
	opportunitySourceRevision,
	sendAthleteHouzeReport,
} from './athleteHouzeReporter.js'

describe('Athlete Houze NILRoster reporter', () => {
	it('fails closed when either server-only setting is missing', () => {
		expect(loadAthleteHouzeReporterConfig({})).toBeNull()
		expect(
			loadAthleteHouzeReporterConfig({ ATHLETE_HOUZE_REPORT_URL: 'https://example.test' })
		).toBeNull()
		expect(
			loadAthleteHouzeReporterConfig({
				ATHLETE_HOUZE_REPORT_URL: 'https://example.test/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'all',
				ATHLETE_HOUZE_REPORT_CANARY_EXTERNAL_ID: 'nil-canary-0001',
			})
		).toBeNull()
	})

	it('keeps synthetic canary available when production enrollment is on', () => {
		expect(
			loadAthleteHouzeReporterConfig({
				ATHLETE_HOUZE_REPORT_URL: 'https://athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'enrolled',
				ATHLETE_HOUZE_REPORT_CANARY_EXTERNAL_ID: 'nil-canary-0001',
			})
		).toMatchObject({ mode: 'canary', canaryExternalAthleteId: 'nil-canary-0001' })
		expect(
			loadAthleteHouzeReporterConfig({
				ATHLETE_HOUZE_REPORT_URL: 'https://athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'enrolled',
			})
		).toBeNull()
	})

	it('refuses to load on the shared-repo beta project', () => {
		expect(
			isAthleteLedgerBetaProject({ VERCEL_PROJECT_ID: ATHLETE_LEDGER_BETA_PROJECT_ID })
		).toBe(true)
		expect(
			loadAthleteHouzeReporterConfig({
				VERCEL_PROJECT_ID: ATHLETE_LEDGER_BETA_PROJECT_ID,
				ATHLETE_HOUZE_REPORT_URL: 'https://athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'canary',
				ATHLETE_HOUZE_REPORT_CANARY_EXTERNAL_ID: 'nil-canary-0001',
			})
		).toBeNull()
		expect(
			loadAthleteHouzeEnrolledReporterConfig({
				VERCEL_PROJECT_ID: ATHLETE_LEDGER_BETA_PROJECT_ID,
				ATHLETE_HOUZE_REPORT_URL: 'https://athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'enrolled',
			})
		).toBeNull()
		expect(
			isAthleteLedgerBetaProject({
				VERCEL_PROJECT_ID: ATHLETE_LEDGER_PRODUCTION_PROJECT_ID,
			})
		).toBe(false)
	})

	it('restricts enrolled Houze endpoints to athletehouze.com', () => {
		expect(isAllowedHouzeEndpoint('https://athletehouze.com/api/app-reports')).toBe(true)
		expect(isAllowedHouzeEndpoint('https://beta.athletehouze.com/api/app-reports')).toBe(
			false
		)
		expect(
			loadAthleteHouzeEnrolledReporterConfig({
				ATHLETE_HOUZE_REPORT_URL: 'https://beta.athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'enrolled',
			})
		).toBeNull()
		expect(
			loadAthleteHouzeEnrolledReporterConfig({
				ATHLETE_HOUZE_REPORT_URL: 'https://athletehouze.com/api/app-reports',
				ATHLETE_HOUZE_REPORT_HMAC_SECRET: 'test-secret',
				ATHLETE_HOUZE_REPORTING_MODE: 'enrolled',
				VERCEL_PROJECT_ID: ATHLETE_LEDGER_PRODUCTION_PROJECT_ID,
			})
		).toMatchObject({ mode: 'enrolled' })
	})

	it('builds deterministic, privacy-minimized NIL opportunity evidence', () => {
		const input = {
			externalAthleteId: 'nil-canary-0001',
			sourceRecordId: 'opportunity-canary-0001',
			occurredAt: '2026-08-09T20:00:00.000Z',
			status: 'idea',
			category: 'local_brand_deal',
			sourceRevision: opportunitySourceRevision({
				updatedAt: '2026-08-09T20:00:00.000Z',
				status: 'idea',
			}),
			environment: 'production' as const,
			enrollmentKind: 'canary' as const,
		}
		const first = buildNilRosterOpportunityReport(input)
		const second = buildNilRosterOpportunityReport(input)
		expect(first.eventId).toBe(second.eventId)
		expect(first.idempotencyKey).toBe(second.idempotencyKey)
		expect(first.sourceSystem).toBe('nil_roster')
		expect(first.evidencePayload.attributes.synthetic_test_data).toBe(true)
		expect(first.consentScope).toBe('support_team')
		expect(JSON.stringify(first)).not.toContain('email')
		expect(JSON.stringify(first)).not.toContain('phone')
		expect(JSON.stringify(first)).not.toContain('school')
	})

	it('keeps A→B→A revisions distinct while retries of one revision dedupe', () => {
		const record = 'opportunity-owned-0001'
		const firstA = buildNilRosterOpportunityReport({
			externalAthleteId: '11111111-1111-4111-8111-111111111111',
			sourceRecordId: record,
			occurredAt: '2026-09-01T10:00:00.000Z',
			status: 'idea',
			category: 'local_brand_deal',
			sourceRevision: '2026-09-01T10:00:00.000Z:idea',
			enrollmentKind: 'production',
		})
		const retryA = buildNilRosterOpportunityReport({
			externalAthleteId: '11111111-1111-4111-8111-111111111111',
			sourceRecordId: record,
			occurredAt: '2026-09-01T10:00:00.000Z',
			status: 'idea',
			category: 'local_brand_deal',
			sourceRevision: '2026-09-01T10:00:00.000Z:idea',
			enrollmentKind: 'production',
		})
		const toB = buildNilRosterOpportunityReport({
			externalAthleteId: '11111111-1111-4111-8111-111111111111',
			sourceRecordId: record,
			occurredAt: '2026-09-02T10:00:00.000Z',
			status: 'pitched',
			category: 'local_brand_deal',
			sourceRevision: '2026-09-02T10:00:00.000Z:pitched',
			enrollmentKind: 'production',
		})
		const returnA = buildNilRosterOpportunityReport({
			externalAthleteId: '11111111-1111-4111-8111-111111111111',
			sourceRecordId: record,
			occurredAt: '2026-09-03T10:00:00.000Z',
			status: 'idea',
			category: 'local_brand_deal',
			sourceRevision: '2026-09-03T10:00:00.000Z:idea',
			enrollmentKind: 'production',
		})
		expect(firstA.idempotencyKey).toBe(retryA.idempotencyKey)
		expect(firstA.idempotencyKey).not.toBe(toB.idempotencyKey)
		expect(toB.idempotencyKey).not.toBe(returnA.idempotencyKey)
		expect(firstA.consentScope).toBe('restricted')
		expect(JSON.stringify(firstA)).not.toMatch(/dealAmount|contract|@|phone/i)
	})

	it('signs the exact body and retries temporary failures', async () => {
		const secret = 'test-secret-do-not-use-in-production'
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(new Response('{}', { status: 503 }))
			.mockResolvedValueOnce(new Response('{"accepted":true}', { status: 202 }))
		const report = { eventId: 'event-0001' }
		const result = await sendAthleteHouzeReport(report, {
			endpoint: 'https://example.test/api/app-reports',
			hmacSecret: secret,
			mode: 'canary',
			canaryExternalAthleteId: 'nil-canary-0001',
			maxAttempts: 2,
			fetchImpl,
		})

		expect(result).toMatchObject({ ok: true, status: 202, attempts: 2 })
		const [, request] = fetchImpl.mock.calls[1]
		const timestamp = request.headers['x-ah-timestamp']
		const expected = createHmac('sha256', secret)
			.update(`${timestamp}.`)
			.update(JSON.stringify(report))
			.digest('hex')
		expect(request.headers['x-ah-signature']).toBe(`sha256=${expected}`)
		expect(request.headers['x-ah-source']).toBeUndefined()
	})

	it('sends X-AH-Source for enrolled production delivery', async () => {
		const secret = 'test-secret-do-not-use-in-production'
		const fetchImpl = vi
			.fn()
			.mockResolvedValueOnce(new Response('{"accepted":true}', { status: 202 }))
		await sendAthleteHouzeReport(
			{ eventId: 'event-0002' },
			{
				endpoint: 'https://athletehouze.com/api/app-reports',
				hmacSecret: secret,
				mode: 'enrolled',
				maxAttempts: 1,
				fetchImpl,
			}
		)
		expect(fetchImpl.mock.calls[0][1].headers['x-ah-source']).toBe('nil_roster')
	})
})
