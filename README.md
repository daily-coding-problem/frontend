<h1>
  <img src="brand/logo.svg" width="44" height="44" align="absmiddle" alt=""> Frontend
</h1>

<p>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="brand/banner.png">
    <img src="brand/banner.gif" width="800" alt="The Daily Coding Problem website: the curriculum, a sample problem, common questions and the sign-up form.">
  </picture>
</p>

<p>
  <a href="pages"><img src="https://img.shields.io/badge/Next.js%2015-pages-DDD7F4?style=flat-square&labelColor=211B42&logo=nextdotjs&logoColor=DDD7F4" alt="Built with Next.js"></a>
  <a href="components"><img src="https://img.shields.io/badge/React-components-DDD7F4?style=flat-square&labelColor=211B42&logo=react&logoColor=DDD7F4" alt="React components"></a>
  <a href="tsconfig.json"><img src="https://img.shields.io/badge/TypeScript-code-DDD7F4?style=flat-square&labelColor=211B42&logo=typescript&logoColor=DDD7F4" alt="Written in TypeScript"></a>
  <a href="tailwind.config.js"><img src="https://img.shields.io/badge/Tailwind%20CSS-styles-DDD7F4?style=flat-square&labelColor=211B42&logo=tailwindcss&logoColor=DDD7F4" alt="Styled with Tailwind CSS"></a>
  <a href="lib/supabase"><img src="https://img.shields.io/badge/Supabase-accounts-DDD7F4?style=flat-square&labelColor=211B42&logo=supabase&logoColor=DDD7F4" alt="Accounts in Supabase"></a>
  <a href="Dockerfile"><img src="https://img.shields.io/badge/Docker-run-DDD7F4?style=flat-square&labelColor=211B42&logo=docker&logoColor=DDD7F4" alt="Runs in Docker"></a>
  <a href=".flox/env/manifest.toml"><img src="https://img.shields.io/badge/Flox-dev%20env-DDD7F4?style=flat-square&labelColor=211B42" alt="Developed and checked with Flox"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/PolyForm%20Shield%201.0.0-license-DDD7F4?style=flat-square&labelColor=211B42" alt="PolyForm Shield 1.0.0 license"></a>
</p>

The Daily Coding Problem website: a twelve-week curriculum, a sample problem, answers to common questions and a sign-up form for the daily problem emails.

An application whose goal is to provide a platform for users to solve daily coding problems and improve their problem-solving skills. Users sign up by providing their email address and DCP will send them a daily coding problem to solve. If the user would like solutions to their past problems, they can upgrade to a _premium_ account.

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Test](#test)
- [License](#license)

## Project Overview

This project is a full-stack application built with Next.js and Tailwind CSS.

## Features

- User authentication
  - Premium account upgrade-flow
  - User profile
- Daily coding problems
  - Problem Solutions (premium feature)

## Installation

Clone the repository.

```bash
git clone https://github.com/daily-coding-problem/frontend.git
cd frontend
```

Install the dependencies.

```bash
pnpm install
```

Create a `.env` file in the root directory and add the environment variables found in [`.env.example`](/.env.example).

## Usage

Start the development server.

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the application.

### Docker

Create the `.env` file from [Installation](#installation) first: the build fails without the two `NEXT_PUBLIC_SUPABASE_` settings. `pnpm install` is not needed. The build writes those two settings into the pages, so build again after changing them.

Build the Docker image.

```bash
docker compose build
```

Run the Docker container.

```bash
docker compose up
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the application.

Inside the container, `localhost` is the container itself, so the example `API_SERVICE` and `MAIL_SERVICE` addresses do not reach services on your computer. With Docker Desktop, set them to `http://host.docker.internal:8080` and `http://host.docker.internal:8081`.

### Sample problem

The home page shows a random problem from the [mail service](https://github.com/daily-coding-problem/mail-service). The site's server asks for it at `MAIL_SERVICE`, so that address must be reachable from the server, not from visitors' browsers. Visitors share one sample for five minutes, because the mail service limits sample renders to 100 per 15 minutes for each network address, and the site's server makes every request from one address. Daily emails are not counted against that limit.

### Sign-up limit

One visitor can check 10 email addresses and sign up 10 addresses a day. After that the form asks them to try again tomorrow. A visitor is a network address, so people who share one connection share its limit.

Set `TRUSTED_PROXIES` to match how visitors reach the site:

- `0`, the default, when they connect to it directly. Behind a proxy this would count all visitors as one.
- The number of proxies, when every request passes through proxies you run and each adds the caller to `X-Forwarded-For`. A number that is too high lets visitors make up an address and avoid the limit.

The counts are kept in the memory of the running site. A restart clears them, and each copy of the site counts on its own.

## Test

The tests in `test/` cover the sign-up routes and the home page's sample problem, and call nothing outside your computer. Checks do not run on a hosted service. The maintainers run them locally with Bellows, a local check runner. Run this from a committed change. It needs Bellows and [Flox](https://flox.dev) installed:

```bash
bellows verify --repository daily-coding-problem/frontend --base origin/main --profile local
```

It installs with the frozen lockfile, type checks, runs the tests, and builds the production site on Node 18 inside the Flox environment in `.flox/`, using placeholder Supabase settings.

Anyone can also run the type check, tests and build on Node 18 after the Installation steps:

```bash
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

## License

This project is licensed under the [PolyForm Shield License 1.0.0](https://polyformproject.org/licenses/shield/1.0.0/) -- see [LICENSE](LICENSE) for details.
