import type { NextApiRequest, NextApiResponse } from 'next';

// The mail service limits sample renders to 100 per 15 minutes for each network address, and this server makes
// every request from one address, so a request for every visit would use up that limit. Visitors within this
// time share one sample instead. Daily emails are not counted against the limit.
const HELD_FOR = 5 * 60 * 1000;

const FAILED = `<!DOCTYPE html>
<html lang="en">
	<title>Sample problem</title>
	<body style="margin: 0; padding: 3rem 1.5rem; font-family: sans-serif; text-align: center">
		<p>We could not load a sample problem. Please try again later.</p>
	</body>
</html>`;

let held: { sample: Promise<string>; ends: number } | undefined;

async function fetchSample(): Promise<string> {
	const response = await fetch(`${process.env.MAIL_SERVICE}/api/v1/mail/problem/random`, {
		signal: AbortSignal.timeout(10_000),
	});

	if (!response.ok) {
		throw new Error(`status ${response.status}`);
	}

	// The email's links have no target, and LeetCode refuses to be shown inside another site's frame
	return (await response.text()).replace(/<a\s(?=[^>]*href="https?:)/g, '<a target="_blank" ');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== 'GET') {
		res.setHeader('Allow', 'GET');
		return res.status(405).json({ message: 'Method not allowed' });
	}

	if (!held || held.ends <= Date.now()) {
		// Held before it arrives, so visitors who come at the same moment share one request
		held = { sample: fetchSample(), ends: Date.now() + HELD_FOR };
	}

	const current = held;

	res.setHeader('Content-Type', 'text/html; charset=utf-8');
	// The problem's text comes from outside and is served from the site's own address: without this, a script
	// in it could act as the visitor
	res.setHeader('Content-Security-Policy', 'sandbox allow-popups allow-popups-to-escape-sandbox');

	try {
		return res.status(200).send(await current.sample);
	} catch (error) {
		if (held === current) {
			held = undefined;
		}

		console.error(`Sample problem unavailable: ${(error as Error).message}`);
		return res.status(502).send(FAILED);
	}
}
