import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Button from './ui/Button'

type EnrollmentStatus = {
	status?: string
	enrollmentKind?: string
	reason?: string
	lastSyncAt?: string | null
	lastError?: string | null
	houzeAthleteId?: string
}

export default function AthleteHouzeEnrollmentCard() {
	const [status, setStatus] = useState<EnrollmentStatus | null>(null)
	const [pairingCode, setPairingCode] = useState('')
	const [message, setMessage] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	async function authedFetch(path: string, init?: RequestInit) {
		if (!supabase) return null
		const { data } = await supabase.auth.getSession()
		const token = data.session?.access_token
		if (!token) return null
		return fetch(path, {
			...init,
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
				...(init?.headers ?? {}),
			},
		})
	}

	async function refresh() {
		const response = await authedFetch('/api/integrations/athlete-houze/status')
		if (!response) {
			setStatus({
				status: 'not_connected',
				reason: 'Sign in to connect a consented Athlete Houze account.',
			})
			return
		}
		if (!response.ok) {
			setStatus({
				status: 'not_connected',
				reason: 'Could not load Athlete Houze enrollment status.',
			})
			return
		}
		setStatus((await response.json()) as EnrollmentStatus)
	}

	useEffect(() => {
		void refresh()
	}, [])

	async function connect() {
		setMessage(null)
		setBusy(true)
		try {
			const response = await authedFetch('/api/integrations/athlete-houze/connect', {
				method: 'POST',
				body: JSON.stringify({ pairingCode: pairingCode.trim().toUpperCase() }),
			})
			if (!response) {
				setMessage('Sign in to redeem a pairing code.')
				return
			}
			if (!response.ok) {
				const body = (await response.json().catch(() => ({}))) as { error?: string }
				setMessage(body.error || 'Could not complete Athlete Houze enrollment.')
				return
			}
			setPairingCode('')
			await refresh()
		} finally {
			setBusy(false)
		}
	}

	async function disconnect() {
		setMessage(null)
		setBusy(true)
		try {
			const response = await authedFetch('/api/integrations/athlete-houze/disconnect', {
				method: 'POST',
				body: JSON.stringify({}),
			})
			if (!response?.ok) {
				setMessage('Could not disconnect Athlete Houze.')
				return
			}
			await refresh()
		} finally {
			setBusy(false)
		}
	}

	return (
		<section className="mb-6 rounded border border-white/10 p-4" data-testid="athlete-houze-enrollment">
			<h2 className="text-lg font-semibold">Athlete Houze</h2>
			<p className="mt-2 text-sm text-gray-300">
				{status?.reason ||
					'Connect a consented Athlete Houze athlete with a pairing code. Opportunity activity is not athletic merit and is not guaranteed earnings.'}
			</p>
			<p className="mt-2 text-xs text-gray-400">
				Private deal amounts, contracts, and business contacts stay in NIL Roster. They are not
				sent for public Passports or college drafts.
			</p>
			{status?.lastSyncAt ? (
				<p className="mt-2 text-xs text-gray-400">
					Last delivery {new Date(status.lastSyncAt).toLocaleString()}
					{status.lastError ? ` · ${status.lastError}` : ''}
				</p>
			) : null}
			<div className="mt-4 flex flex-wrap items-end gap-2">
				<label className="flex min-w-[16rem] flex-col text-xs text-gray-300">
					Pairing code
					<input
						value={pairingCode}
						onChange={event => setPairingCode(event.target.value.toUpperCase())}
						placeholder="AHNR-XXXX-XXXX"
						className="mt-1 rounded border border-white/20 bg-black/40 px-3 py-2 text-sm"
						disabled={busy}
					/>
				</label>
				<Button onClick={() => void connect()} disabled={busy || pairingCode.trim().length < 8}>
					{busy ? 'Working…' : 'Connect'}
				</Button>
				{status?.enrollmentKind === 'production' ? (
					<Button onClick={() => void disconnect()} disabled={busy}>
						Disconnect
					</Button>
				) : null}
			</div>
			{message ? <p className="mt-2 text-xs text-amber-200">{message}</p> : null}
		</section>
	)
}
