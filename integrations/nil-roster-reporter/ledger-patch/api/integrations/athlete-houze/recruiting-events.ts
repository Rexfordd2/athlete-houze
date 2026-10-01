import type { VercelRequest, VercelResponse } from '@vercel/node'
import {
	NIL_RECEIVER_HEADER,
	handleRecruitingEvents,
	loopbackAddress,
	readHeader,
} from '../../_lib/athleteHouzeRecruitingReceiver'

function rawBody(req: VercelRequest): string {
	const withRaw = req as VercelRequest & { rawBody?: unknown }
	if (typeof withRaw.rawBody === 'string') return withRaw.rawBody
	if (typeof req.body === 'string') return req.body
	return ''
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
	res.setHeader('Cache-Control', 'no-store')
	res.setHeader('X-AH-Receiver', NIL_RECEIVER_HEADER)
	const result = await handleRecruitingEvents({
		method: req.method,
		rawBody: rawBody(req),
		signatureHeader: readHeader(req.headers, 'x-ah-signature'),
		timestampHeader: readHeader(req.headers, 'x-ah-timestamp'),
		dropAck: readHeader(req.headers, 'x-ah-dev-drop-ack') === '1',
		loopback: loopbackAddress(req.socket?.localAddress),
	})
	if (result.dropped) {
		req.socket.destroy()
		return
	}
	if (result.status === 405) res.setHeader('Allow', 'POST')
	res.status(result.status).json(result.body)
}
