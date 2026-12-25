import { isIP } from 'node:net';
import type { NextApiRequest, NextApiResponse } from 'next';

const CALLS = 10;
const DAY = 24 * 60 * 60 * 1000;

const LIMITED = 'Too many sign-ups from your network. Please try again tomorrow.';

function visitorAddress(req: NextApiRequest): string {
	const proxies = Number(process.env.TRUSTED_PROXIES) || 0;

	// Each proxy adds the address it was called from at the end, and a visitor can put anything before that.
	// Counting back from the end by the proxies we run is what keeps a made-up address from being believed.
	const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',');
	const reported = proxies > 0 ? forwarded.at(-proxies)?.trim() : undefined;

	return reported && isIP(reported) ? reported : req.socket.remoteAddress ?? '';
}

// One home connection is commonly handed a /56 of IPv6 addresses and may call from any of them, so the /56
// is counted as one visitor. IPv4 written as IPv6 is unwrapped first, or all of IPv4 would share one /56.
function network(address: string): string {
	const ipv4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(address);

	if (ipv4 || isIP(address) !== 6) {
		return ipv4 ? ipv4[1] : address;
	}

	const [start, end] = address.split('::').map((part) => part ? part.split(':') : []);
	const groups = end ? [...start, ...Array(8 - start.length - end.length).fill('0'), ...end] : start;
	const [a, b, c, d] = groups.map((group) => parseInt(group, 16));

	return [a, b, c, d & 0xff00].join(':');
}

// Returns a check that answers 429 and returns true once a visitor has used up the day's calls. The counts
// live in this process, so a restart clears them and each running copy of the site keeps its own.
export function visitorLimit() {
	const visitors = new Map<string, { calls: number; ends: number }>();

	return (req: NextApiRequest, res: NextApiResponse): boolean => {
		const now = Date.now();

		visitors.forEach(({ ends }, key) => {
			if (ends <= now) {
				visitors.delete(key);
			}
		});

		const key = network(visitorAddress(req));
		const visitor = visitors.get(key) ?? { calls: 0, ends: now + DAY };

		// Counted before the caller awaits anything, so calls sent at the same moment are all counted
		visitor.calls++;
		visitors.set(key, visitor);

		if (visitor.calls <= CALLS) {
			return false;
		}

		console.error('Sign-up call refused: over the daily limit for one visitor');
		res.setHeader('Retry-After', Math.ceil((visitor.ends - now) / 1000));
		res.status(429).json({ message: LIMITED });
		return true;
	};
}
