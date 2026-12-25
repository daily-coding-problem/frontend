import type { NextApiRequest, NextApiResponse } from 'next';
import { visitorLimit } from '../../lib/visitor-limit';

const UNAVAILABLE = 'We could not check your email address. Please try again later.';

const overLimit = visitorLimit();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
	if (req.method !== 'POST') {
		res.setHeader('Allow', 'POST');
		return res.status(405).json({ message: 'Method not allowed' });
	}

	if (overLimit(req, res)) {
		return;
	}

	const { email } = req.body ?? {};

	let ip;
	if (process.env.NODE_ENV !== 'production') {
		console.log('ZeroBounce API Sandbox Mode enabled');

		// ZeroBounce API Sandbox Mode (v2)
		// See: https://www.zerobounce.net/docs/email-validation-api-quickstart/#sandbox_mode__v2__

		ip = '99.110.204.1'; // Using this IP address will prevent the API from consuming credits

		// Make sure the email is one of the valid test emails
		const testEmails = [
			'disposable@example.com',
			'invalid@example.com',
			'valid@example.com',
			'toxic@example.com',
			'donotmail@example.com',
			'spamtrap@example.com',
			'abuse@example.com',
			'unknown@example.com',
			'catch_all@example.com',
			'antispam_system@example.com',
			'does_not_accept_mail@example.com',
			'exception_occurred@example.com',
			'failed_smtp_connection@example.com',
			'failed_syntax_check@example.com',
			'forcible_disconnect@example.com',
			'global_suppression@example.com',
			'greylisted@example.com',
			'leading_period_removed@example.com',
			'mail_server_did_not_respond@example.com',
			'mail_server_temporary_error@example.com',
			'mailbox_quota_exceeded@example.com',
			'mailbox_not_found@example.com',
			'no_dns_entries@example.com',
			'possible_trap@example.com',
			'possible_typo@example.com',
			'role_based@example.com',
			'timeout_exceeded@example.com',
			'unroutable_ip_address@example.com',
			'free_email@example.com',
			'role_based_catch_all@example.com'
		];

		if (!testEmails.includes(email)) {
			console.error('Email check refused: not one of the ZeroBounce test emails');
			return res.status(400).json({ isValid: false });
		}
	}

	try {
		const response = await fetch(`https://api.zerobounce.net/v2/validate?api_key=${process.env.ZEROBOUNCE_API_KEY}&email=${encodeURIComponent(email)}&ip_address=${encodeURIComponent(ip || '')}`);
		const data = await response.json();

		// ZeroBounce reports a bad key or spent credits as a 200 with no status, which says nothing about the address
		if (!response.ok || !data.status) {
			console.error(`Email check unavailable: ${response.status}`);
			return res.status(502).json({ message: UNAVAILABLE });
		}

		const isValid = data.status === 'valid' && data.sub_status !== 'disposable';

		if (isValid) {
			console.log('Email check passed');
			return res.status(200).json({ isValid: true });
		} else {
			console.error('Email check found an invalid address');
			return res.status(400).json({ isValid: false });
		}
	} catch (error) {
		console.error(`Email check failed: ${(error as Error).name}`);
		return res.status(502).json({ message: UNAVAILABLE });
	}
}
