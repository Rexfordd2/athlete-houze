import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function read(rel: string): string {
	return fs.readFileSync(path.join(root, rel), 'utf8')
}

describe('Athlete Houze enrollment static contract', () => {
	it('keeps canary app_metadata checks in the reporter and browser helper', () => {
		const report = read('api/integrations/athlete-houze/report.ts')
		const evidence = read('src/lib/athleteHouzeEvidence.ts')
		const reporter = read('api/_lib/athleteHouzeReporter.ts')
		expect(report).toContain('workflow_cloud_persistence_canary')
		expect(report).toContain('synthetic_test_data')
		expect(report).toContain('missing_consent')
		expect(report).toContain('canary_must_use_canary_path')
		expect(evidence).toContain('workflow_cloud_persistence_canary')
		expect(evidence).toContain('nil-canary-')
		expect(reporter).toContain("mode !== 'canary' && mode !== 'enrolled'")
		expect(reporter).toContain('ATHLETE_LEDGER_BETA_PROJECT_ID')
		expect(reporter).toContain('www.athletehouze.com')
	})

	it('adds additive RLS-owned enrollment and outbox tables', () => {
		const sql = read(
			'supabase/migrations/20260910_athlete_houze_enrollment_outbox.sql'
		).toLowerCase()
		expect(sql).toContain('create table if not exists public.athlete_houze_enrollments')
		expect(sql).toContain('create table if not exists public.athlete_houze_delivery_outbox')
		expect(sql).toContain('auth.uid() = user_id')
		expect(sql).toContain('unique (event_identity)')
		expect(sql).not.toMatch(/(^|\n)\s*drop\s+table\b/)
		expect(sql).not.toMatch(/(^|\n)\s*truncate\s+/)
	})

	it('documents production-only Houze secrets and frozen beta', () => {
		const docs = read('docs/vercel-deployment-ownership.md')
		expect(docs).toContain('prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy')
		expect(docs).toContain('prj_WTkyOHR07dtGS1TOIlk94WoBNmfK')
		expect(docs).toContain('Do not set Houze secrets on beta')
		expect(docs).toContain('beta.athletehouze.com')
	})
})
