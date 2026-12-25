import type { NextApiRequest, NextApiResponse } from 'next';
import { visitorLimit } from '../../lib/visitor-limit';

const FAILED = 'We could not sign you up. Please try again later.';

const overLimit = visitorLimit();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== 'POST') {
		res.setHeader('Allow', 'POST');
		return res.status(405).json({ message: 'Method not allowed' });
	}

	if (overLimit(req, res)) {
		return;
	}

	const { email, timeZone } = req.body ?? {};

	try {
		const response = await fetch(`${process.env.API_SERVICE}/api/v1/subscriptions/subscribe`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ email, timezone: timeZone }),
			signal: AbortSignal.timeout(10_000),
		});

		// The service accepts with 202 only, so another 2xx means API_SERVICE points at something else.
		// Its text stays here: nothing it says may tell a visitor whether an address is already known.
		if (response.status !== 202) {
			console.error(`Subscribe refused: ${response.status}`);
			return res.status(502).json({ message: FAILED });
		}

		return res.status(200).json({ success: true });
	} catch (error) {
		console.error(`Subscribe failed: ${(error as Error).name}`);
		return res.status(502).json({ message: FAILED });
	}
}
