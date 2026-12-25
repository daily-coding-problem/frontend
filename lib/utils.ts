import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs))
}

const prettyPrint = (name: string) => {
	return name
		.replace(/-/g, ' ')
		.replace(/\b\w/g, (char) => char.toUpperCase());
}

// Its message is written for the visitor, unlike that of any other error a check can throw
class SignUpLimitError extends Error {}

// Throws when the address could not be checked, which says nothing about the address itself
const verifyEmail = async (email: string): Promise<boolean> => {
	const response = await fetch('/api/verify-email', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({ email })
	});

	// 400 is the route's answer for an address that failed the check
	if (response.status === 400) {
		return false;
	}

	if (response.status === 429) {
		throw new SignUpLimitError((await response.json()).message);
	}

	if (!response.ok) {
		throw new Error(`Email check failed: ${response.status}`);
	}

	const { isValid } = await response.json();

	return isValid;
};

export {
	SignUpLimitError,
	prettyPrint,
	verifyEmail
};
