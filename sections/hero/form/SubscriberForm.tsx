import * as React from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useState, useEffect } from 'react';
import { z } from 'zod';
import ConfettiButton from '@components/ConfettiButton';
import {SignUpLimitError, verifyEmail} from "@lib/utils";
import {toast} from "react-hot-toast";

interface SubscriberFormProps {
	onSuccess: () => void;
	formValues: FormValues;
}

const schema = z.object({
	email: z.string().email('Invalid email address'),
	timeZone: z.string(),
});

type FormValues = z.infer<typeof schema>;

const SubscriberForm: React.FC<SubscriberFormProps> = ({ onSuccess, formValues }) => {
	const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm<FormValues>({
		defaultValues: formValues,
	});
	const [error, setError] = useState('');
	const [showConfetti, setShowConfetti] = useState(false);

	useEffect(() => {
		reset(formValues);
	}, [formValues, reset]);

	const onSubmit: SubmitHandler<FormValues> = async (data: FormValues) => {
		setError('');
		setShowConfetti(false);

		const fail = (message: string) => {
			setError(message);
			toast.error(message);
		};

		try {
			if (!await verifyEmail(data.email)) {
				fail('Email is invalid. Please enter a valid email address.');
				return;
			}

			const response = await fetch('/api/subscribe', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					...data,
					timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
				})
			});

			if (response.ok) {
				setShowConfetti(true);
				onSuccess();
			} else {
				const { message } = await response.json();
				fail(message);
			}
		} catch (error) {
			// Otherwise the email check could not run, or a server answered with no readable message
			fail(error instanceof SignUpLimitError ? error.message : 'We could not sign you up. Please try again later.');
		}
	}

	return (
		<form onSubmit={handleSubmit(onSubmit)} className="form-example">
			<label className="font-semibold text-sm text-gray-600 block">
				Get the emails for free, starting now, no questions asked.
			</label>
			<div className="text-xs text-red-500 my-1" style={{ minHeight: '16px' }}>
				{errors.email ? (
					errors.email.type === 'required' ? errors.email.message : errors.email.message
				) : error}
			</div>
			<input
				{...register('email', {
					required: 'Email is required',
				})}
				type="email"
				className="w-full rounded placeholder-gray-500 py-1 px-2 border border-gray-300 focus:shadow focus:outline-none mb-4"
				placeholder="Enter your email address"
			/>
			<ConfettiButton
				text="Subscribe"
				isLoading={isSubmitting}
				disabled={isSubmitting}
				showConfetti={showConfetti}
				onClick={handleSubmit(onSubmit)}
			/>
		</form>
	);
};

export default SubscriberForm;
