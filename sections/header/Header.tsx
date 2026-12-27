"use client"

import * as React from 'react'
import { useEffect, useState } from 'react'
import { Menu } from 'lucide-react'

import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { useSupabase } from '@/hooks/useSupabase'

const Logo: React.FC = () => (
	<a href="/" className="flex items-center space-x-2 text-xl font-semibold text-black">
		<img src="/logo.svg" width="40" height="40" alt="" />
		<span>Daily Coding Problem</span>
	</a>
)

type NavLinksProps = {
	isMobile?: boolean
	isLoggedIn: boolean
}

const NavLinks: React.FC<NavLinksProps> = ({ isMobile = false, isLoggedIn = false }) => {
	const baseButtonClass = isMobile ? "w-full justify-start" : ""

	return (
		<div className={`flex ${isMobile ? 'flex-col space-y-4' : 'items-center space-x-4'}`}>
			{!isLoggedIn && (
				<Button variant="outline" className={`${baseButtonClass} text-black border-gray-300 rounded-full hover:bg-indigo-100`} asChild>
					<a href="/login">Sign In</a>
				</Button>
			)}
			<Button className={`${baseButtonClass} bg-indigo-600 text-white hover:bg-indigo-700`} asChild>
				<a href="/premium">Get Premium</a>
			</Button>
		</div>
	)
}

export default function Header() {
	const { session } = useSupabase()
	const [isScrolled, setIsScrolled] = useState(false)

	useEffect(() => {
		const handleScroll = () => {
			if (window.scrollY > 0) {
				setIsScrolled(true)
			} else {
				setIsScrolled(false)
			}
		}

		window.addEventListener('scroll', handleScroll)

		return () => {
			window.removeEventListener('scroll', handleScroll)
		}
	}, [])

	return (
		<header className={`sticky top-0 z-40 w-full bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60 transition-all duration-200 ${isScrolled ? 'border-b border-gray-200' : ''}`}>
			<div className="container mx-auto px-6 sm:px-8 md:px-12 lg:px-16">
				<div className="flex h-16 items-center justify-between">
					<div className="flex items-center">
						<Logo />
					</div>
					<nav className="hidden md:flex items-center space-x-4">
						<NavLinks isLoggedIn={!!session} />
					</nav>
					<Sheet>
						<SheetTrigger asChild>
							<Button variant="ghost" size="icon" className="md:hidden text-black hover:bg-indigo-100">
								<Menu className="h-4 w-4" />
								<span className="sr-only">Toggle menu</span>
							</Button>
						</SheetTrigger>
						<SheetContent side="right" className="w-[300px] sm:w-[400px]">
							<nav className="mt-6">
								<NavLinks isMobile isLoggedIn={!!session} />
							</nav>
						</SheetContent>
					</Sheet>
				</div>
			</div>
		</header>
	)
}
